from fastapi import HTTPException
from postgrest.exceptions import APIError
from supabase import Client

from ..exception_handlers import DatabaseOperationError, execute_query


def list_visible_exercises(client: Client, user_id: str):
    return execute_query(
        client.table("exercises")
        .select("*")
        .eq("created_by", user_id)
        .order("category")
        .order("name"),
        "Failed to load exercises",
    )


def ensure_exercise_name_available(
    admin_client: Client,
    name: str,
    user_id: str,
    exclude_exercise_id: str | None = None,
) -> None:
    query = (
        admin_client.table("exercises")
        .select("name")
        .eq("created_by", user_id)
    )
    if exclude_exercise_id:
        query = query.neq("id", exclude_exercise_id)
    visible = execute_query(
        query,
        "Failed to check exercise name",
    )
    wanted = name.casefold()
    if any(
        (row.get("name") or "").strip().casefold() == wanted
        for row in (visible.data or [])
    ):
        raise HTTPException(
            status_code=409,
            detail="An exercise with this name already exists.",
        )


def create_custom_exercise(
    admin_client: Client,
    name: str,
    category: str,
    user_id: str,
):
    try:
        return admin_client.table("exercises").insert(
            {
                "name": name,
                "category": category,
                "created_by": user_id,
            }
        ).execute()
    except APIError as exc:
        if getattr(exc, "code", None) == "23505":
            raise HTTPException(
                status_code=409,
                detail="An exercise with this name already exists.",
            ) from exc
        raise DatabaseOperationError("Failed to create exercise", exc.message) from exc


def update_custom_exercise(
    admin_client: Client,
    exercise_id: str,
    name: str,
    user_id: str,
    category: str | None = None,
):
    updates = {"name": name}
    if category is not None:
        updates["category"] = category

    try:
        return (
            admin_client.table("exercises")
            .update(updates)
            .eq("id", exercise_id)
            .eq("created_by", user_id)
            .select("*")
            .execute()
        )
    except APIError as exc:
        if getattr(exc, "code", None) == "23505":
            raise HTTPException(
                status_code=409,
                detail="An exercise with this name already exists.",
            ) from exc
        raise DatabaseOperationError("Failed to update exercise", exc.message) from exc


def user_has_workout_logs(
    admin_client: Client,
    exercise_id: str,
    user_id: str,
) -> bool:
    result = execute_query(
        admin_client.table("workout_logs")
        .select("id")
        .eq("exercise_id", exercise_id)
        .eq("user_id", user_id)
        .limit(1),
        "Failed to verify exercise workout history",
    )
    return bool(result.data)


def get_exercise(client: Client, exercise_id: str, columns: str, operation: str):
    return execute_query(
        client.table("exercises")
        .select(columns)
        .eq("id", exercise_id)
        .limit(1),
        operation,
    )


def delete_custom_exercise(
    admin_client: Client,
    exercise_id: str,
    user_id: str,
) -> None:
    execute_query(
        admin_client.table("exercises")
        .delete()
        .eq("id", exercise_id)
        .eq("created_by", user_id),
        "Failed to delete exercise",
    )
