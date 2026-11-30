from supabase import Client

from ..exception_handlers import execute_query


def list_user_favorite_exercises(client: Client, user_id: str):
    return execute_query(
        client.table("user_exercise_favorites")
        .select("exercise_id")
        .eq("user_id", user_id),
        "Failed to load favorite exercises",
    )


def add_user_favorite_exercise(
    client: Client,
    user_id: str,
    exercise_id: str,
):
    return execute_query(
        client.table("user_exercise_favorites").upsert(
            {"user_id": user_id, "exercise_id": exercise_id},
            on_conflict="user_id,exercise_id",
            ignore_duplicates=True,
        ),
        "Failed to pin exercise",
    )


def remove_user_favorite_exercise(
    client: Client,
    user_id: str,
    exercise_id: str,
):
    return execute_query(
        client.table("user_exercise_favorites")
        .delete()
        .eq("user_id", user_id)
        .eq("exercise_id", exercise_id),
        "Failed to unpin exercise",
    )
