from fastapi import APIRouter, Depends, HTTPException

from ..data import exercises as exercise_data
from ..data import workout_logs
from ..dependencies import UserContext, get_current_user_context
from ..exercise_categories import CARDIO_CATEGORY, normalize_exercise_category

router = APIRouter(prefix="/api")


def build_progress_series(rows, is_cardio: bool = False):
    if is_cardio:
        best_by_date = {}
        for row in rows or []:
            date_value = row.get("log_date")
            duration = row.get("duration_seconds")
            if not date_value or duration is None or int(duration) <= 0:
                continue
            distance = row.get("distance_km")
            if distance is None or float(distance) <= 0:
                continue
            pace = int(duration) / float(distance)
            current = best_by_date.get(date_value)
            if current is None or pace < current[0]:
                best_by_date[date_value] = (pace, row)

        result = []
        for date_value in sorted(best_by_date):
            row = best_by_date[date_value][1]
            distance = float(row["distance_km"])
            result.append({
                "date": date_value,
                "duration_seconds": int(row["duration_seconds"]),
                "distance_km": int(distance) if distance.is_integer() else distance,
            })
        return result

    best_by_date = {}

    for row in rows or []:
        date_value = row.get("log_date")
        if not date_value:
            continue

        weight = float(row.get("weight") or 0)
        reps = float(row.get("reps") or 0)
        current = best_by_date.get(date_value)
        if current is None or (weight, reps) > current[:2]:
            best_by_date[date_value] = (weight, reps)

    result = []
    for date_value in sorted(best_by_date):
        weight, reps = best_by_date[date_value]
        volume = weight * reps
        result.append({
            "date": date_value,
            "volume": int(volume) if volume.is_integer() else volume,
            "reps": int(reps) if reps.is_integer() else reps,
            "weight": int(weight) if weight.is_integer() else weight,
        })

    return result


def build_session_summary(rows):
    grouped = {}

    for row in rows or []:
        date_value = row.get("log_date")
        if not date_value:
            continue

        exercise = row.get("exercises")
        exercise_name = exercise.get("name") if isinstance(exercise, dict) else None
        if not exercise_name:
            exercise_name = "Unknown Exercise"
        exercise_category = normalize_exercise_category(
            exercise.get("category") if isinstance(exercise, dict) else None
        )

        is_cardio = exercise_category == CARDIO_CATEGORY
        weight_val = float(row.get("weight") or 0) if not is_cardio else 0
        reps_val = float(row.get("reps") or 0) if not is_cardio else 0
        weight = int(weight_val) if weight_val.is_integer() else weight_val
        reps = int(reps_val) if reps_val.is_integer() else reps_val
        duration = row.get("duration_seconds") if is_cardio else None
        duration = int(duration) if duration is not None else None
        distance = row.get("distance_km") if is_cardio else None
        if distance is not None:
            distance = float(distance)
            if distance.is_integer():
                distance = int(distance)
        volume = weight_val * reps_val
        if float(volume).is_integer():
            volume = int(volume)
        log_id = row.get("id")
        exercise_id = row.get("exercise_id")

        if date_value not in grouped:
            grouped[date_value] = {"date": date_value, "total_volume": 0.0, "entries": []}

        grouped[date_value]["total_volume"] += volume
        grouped[date_value]["entries"].append(
            {
                "log_id": log_id,
                "exercise_id": exercise_id,
                "exercise_name": exercise_name,
                "exercise_category": exercise_category,
                "weight": None if is_cardio else weight,
                "reps": None if is_cardio else reps,
                "volume": volume,
                "duration_seconds": duration,
                "distance_km": distance,
            }
        )

    result = []
    for date_value in sorted(grouped, reverse=True):
        session = grouped[date_value]
        volume_value = session["total_volume"]
        if float(volume_value).is_integer():
            volume_value = int(volume_value)
        result.append({
            "date": session["date"],
            "total_volume": volume_value,
            "entries": session["entries"],
        })

    return result


def build_dashboard_summary(rows):
    grouped = {}

    for row in rows or []:
        date_value = row.get("log_date")
        if not date_value:
            continue

        exercise = row.get("exercises")
        category = normalize_exercise_category(
            exercise.get("category") if isinstance(exercise, dict) else None
        )
        session = grouped.setdefault(
            date_value,
            {"date": date_value, "total_volume": 0.0, "categories": {}},
        )
        session["categories"][category] = (
            session["categories"].get(category, 0) + 1
        )

        if category != CARDIO_CATEGORY:
            session["total_volume"] += float(row.get("weight") or 0) * float(
                row.get("reps") or 0
            )

    sessions = []
    for session in sorted(grouped.values(), key=lambda item: item["date"], reverse=True):
        category = max(
            session["categories"],
            key=session["categories"].get,
        )
        volume = session["total_volume"]
        sessions.append(
            {
                "date": session["date"],
                "total_volume": int(volume) if volume.is_integer() else volume,
                "category": category,
            }
        )

    return {
        "sessions": sessions,
        "total_days_exercised": len(sessions),
    }


@router.get("/workout-sessions")
def get_workout_sessions(
    user_context: UserContext = Depends(get_current_user_context),
):
    client, user = user_context

    result = workout_logs.list_user_session_logs(client, user.id)

    return {"sessions": build_session_summary(result.data or [])}


@router.get("/workout-dashboard")
def get_workout_dashboard(
    user_context: UserContext = Depends(get_current_user_context),
):
    client, _ = user_context
    result = workout_logs.get_user_dashboard_summary(client)
    if not isinstance(result.data, dict):
        raise HTTPException(
            status_code=500,
            detail="Failed to load dashboard workouts: unexpected database response.",
        )
    return result.data


@router.get("/workout-logs/progress")
def get_workout_progress(
    exercise_id: str,
    user_context: UserContext = Depends(get_current_user_context),
):
    client, user = user_context

    exercise_result = exercise_data.get_exercise(
        client, exercise_id, "category", "Failed to load exercise"
    )

    if not exercise_result.data:
        raise HTTPException(status_code=404, detail="Exercise not found.")
    exercise_category = normalize_exercise_category(
        exercise_result.data[0].get("category")
    )
    is_cardio = exercise_category == CARDIO_CATEGORY

    result = workout_logs.list_user_exercise_progress(
        client, user.id, exercise_id
    )

    return {
        "progress": build_progress_series(result.data or [], is_cardio=is_cardio),
        "exercise_category": exercise_category,
    }
