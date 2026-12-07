import math
import re

from fastapi import APIRouter, Depends, HTTPException

from ..data_access import get_admin_client
from ..data import exercises as exercise_data
from ..data import exercise_favorites
from ..dependencies import UserContext, get_current_user_context
from ..exercise_categories import (
    CARDIO_CATEGORY,
    CARDIO_DISTANCES_KM,
    normalize_exercise_category,
)
from ..schemas import ExercisePayload, ExerciseUpdatePayload, WorkoutLogPayload

router = APIRouter(prefix="/api")


def serialize_exercise(exercise: dict) -> dict:
    return {
        **exercise,
        "exercise_category": normalize_exercise_category(exercise.get("category")),
    }


get_exercise_category = normalize_exercise_category


def validate_workout_log_payload(
    payload: WorkoutLogPayload, exercise_category: str | None
) -> None:
    category = normalize_exercise_category(exercise_category)
    if category == CARDIO_CATEGORY:
        if payload.duration_seconds is None or payload.duration_seconds <= 0:
            raise ValueError("Duration must be greater than zero for cardio exercises.")
        if (
            payload.distance_km is None
            or not math.isfinite(payload.distance_km)
            or payload.distance_km not in CARDIO_DISTANCES_KM
        ):
            raise ValueError(
                f"Distance must be one of {', '.join(map(str, CARDIO_DISTANCES_KM))} km for cardio exercises."
            )
        if payload.weight is not None or payload.reps is not None:
            raise ValueError("Weight and reps are not accepted for cardio exercises.")
        return

    if payload.duration_seconds is not None:
        raise ValueError("Duration is only accepted for cardio exercises.")
    if payload.distance_km is not None:
        raise ValueError("Distance is only accepted for cardio exercises.")
    if payload.weight is None:
        raise ValueError("Weight is required for non-cardio exercises.")
    if payload.reps is None:
        raise ValueError("Reps are required for non-cardio exercises.")
    if payload.weight < 0:
        raise ValueError("Weight must be zero or greater.")
    if payload.reps <= 0:
        raise ValueError("Reps must be greater than zero.")


def normalize_exercise_name(raw_name: str) -> str:
    cleaned = (raw_name or "").strip()
    cleaned = re.sub(r"[_-]+", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned)
    cleaned = cleaned.strip()

    if not cleaned:
        raise ValueError("Exercise name is required.")
    if len(cleaned) > 80:
        raise ValueError("Exercise name must be 80 characters or fewer.")

    return cleaned


@router.get("/exercises")
def list_exercises(
    user_context: UserContext = Depends(get_current_user_context),
):
    client, user = user_context
    result = exercise_data.list_visible_exercises(client, user.id)

    return {"exercises": [serialize_exercise(exercise) for exercise in (result.data or [])]}


@router.get("/exercise-favorites")
def list_favorite_exercises(
    user_context: UserContext = Depends(get_current_user_context),
):
    client, user = user_context
    result = exercise_favorites.list_user_favorite_exercises(client, user.id)
    return {"exercise_ids": [row["exercise_id"] for row in (result.data or [])]}


@router.put("/exercise-favorites/{exercise_id}")
def pin_exercise(
    exercise_id: str,
    user_context: UserContext = Depends(get_current_user_context),
):
    client, user = user_context
    existing = exercise_data.get_exercise(
        client,
        exercise_id,
        "id",
        "Failed to verify exercise",
    )
    if not existing.data:
        raise HTTPException(status_code=404, detail="Exercise not found.")

    exercise_favorites.add_user_favorite_exercise(client, user.id, exercise_id)
    return {"exercise_id": exercise_id, "pinned": True}


@router.delete("/exercise-favorites/{exercise_id}")
def unpin_exercise(
    exercise_id: str,
    user_context: UserContext = Depends(get_current_user_context),
):
    client, user = user_context
    exercise_favorites.remove_user_favorite_exercise(client, user.id, exercise_id)
    return {"exercise_id": exercise_id, "pinned": False}


@router.post("/exercises")
def create_exercise(
    payload: ExercisePayload,
    user_context: UserContext = Depends(get_current_user_context),
):
    client, user = user_context

    try:
        name = normalize_exercise_name(payload.name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    admin_client = get_admin_client()
    exercise_data.ensure_exercise_name_available(admin_client, name, user.id)
    created = exercise_data.create_custom_exercise(
        admin_client,
        name,
        payload.category,
        user.id,
    )

    return {"exercise": serialize_exercise(created.data[0]), "created": True}


@router.patch("/exercises/{exercise_id}")
def update_exercise(
    exercise_id: str,
    payload: ExerciseUpdatePayload,
    user_context: UserContext = Depends(get_current_user_context),
):
    _, user = user_context

    try:
        name = normalize_exercise_name(payload.name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    admin_client = get_admin_client()
    existing = exercise_data.get_exercise(
        admin_client,
        exercise_id,
        "id, created_by, category",
        "Failed to look up exercise",
    )

    if not existing.data:
        raise HTTPException(status_code=404, detail="Exercise not found.")
    if existing.data[0].get("created_by") != user.id:
        raise HTTPException(
            status_code=403,
            detail="You can only edit exercises you created yourself.",
        )

    current_category = normalize_exercise_category(existing.data[0].get("category"))
    category = payload.category or current_category
    if (
        (current_category == CARDIO_CATEGORY) != (category == CARDIO_CATEGORY)
        and exercise_data.user_has_workout_logs(admin_client, exercise_id, user.id)
    ):
        raise HTTPException(
            status_code=409,
            detail=(
                "The category cannot switch between cardio and strength while "
                "this exercise has workout logs."
            ),
        )

    exercise_data.ensure_exercise_name_available(
        admin_client,
        name,
        user.id,
        exclude_exercise_id=exercise_id,
    )
    updated = exercise_data.update_custom_exercise(
        admin_client,
        exercise_id,
        name,
        user.id,
        category if payload.category is not None else None,
    )
    if not updated.data:
        raise HTTPException(status_code=404, detail="Exercise not found.")

    return {"exercise": serialize_exercise(updated.data[0])}


@router.delete("/exercises/{exercise_id}")
def delete_exercise(
    exercise_id: str,
    user_context: UserContext = Depends(get_current_user_context),
):
    client, user = user_context

    existing = exercise_data.get_exercise(
        client,
        exercise_id,
        "id, created_by",
        "Failed to look up exercise",
    )

    if not existing.data:
        raise HTTPException(status_code=404, detail="Exercise not found.")

    exercise_row = existing.data[0]
    if exercise_row.get("created_by") != user.id:
        raise HTTPException(
            status_code=403,
            detail="You can only delete exercises you created yourself.",
        )

    exercise_data.delete_custom_exercise(
        get_admin_client(),
        exercise_id,
        user.id,
    )

    return {"message": "Exercise deleted successfully."}
