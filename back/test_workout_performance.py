from datetime import date, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from back.data import workout_logs
from back.dependencies import get_current_user_context
from back.exercise_categories import CARDIO_CATEGORY, normalize_exercise_category
from back.main import app
from back.routers import sessions


def _make_logs(count):
    rows = []
    start_date = date(2026, 1, 1)
    for index in range(count):
        category = "Cardio" if index % 4 == 0 else "Push"
        rows.append({
            "id": f"log-{index:05}",
            "user_id": "user-1",
            "exercise_id": "run" if category == "Cardio" else "press",
            "log_date": (start_date + timedelta(days=index % 3)).isoformat(),
            "weight": None if category == "Cardio" else 10,
            "reps": None if category == "Cardio" else 2,
            "duration_seconds": 1200 if category == "Cardio" else None,
            "distance_km": 5 if category == "Cardio" else None,
            "created_at": (
                f"2026-01-01T00:00:{index // 1_000_000:02}."
                f"{index % 1_000_000:06}+00:00"
            ),
            "exercises": {
                "name": "Run" if category == "Cardio" else "Press",
                "category": category,
            },
        })
    return rows


class CappedQuery:
    def __init__(self, client):
        self.client = client
        self.filters = []
        self.orders = []
        self.offset = 0
        self.end = None

    def select(self, _columns):
        return self

    def eq(self, key, value):
        self.filters.append((key, value))
        return self

    def order(self, key, desc=False):
        self.orders.append((key, desc))
        return self

    def range(self, start, end):
        self.offset = start
        self.end = end
        self.client.offsets.append(start)
        return self

    def execute(self):
        rows = [
            row for row in self.client.rows
            if all(row.get(key) == value for key, value in self.filters)
        ]
        for key, desc in reversed(self.orders):
            rows.sort(key=lambda row: row.get(key), reverse=desc)
        end = self.end + 1 if self.end is not None else len(rows)
        return SimpleNamespace(
            data=rows[self.offset : min(end, self.offset + self.client.row_cap)]
        )


class CappedClient:
    def __init__(self, rows, row_cap=1000):
        self.rows = rows
        self.row_cap = row_cap
        self.offsets = []

    def table(self, _table):
        return CappedQuery(self)


@pytest.mark.parametrize("row_count", [0, 999, 1000, 1001, 1207])
@pytest.mark.parametrize(
    ("loader", "sort_key", "reverse", "filter_rows"),
    [
        (
            lambda client: workout_logs.list_user_workout_logs(client, "user-1"),
            lambda row: (row["log_date"], row["created_at"]),
            True,
            lambda rows: rows,
        ),
        (
            lambda client: workout_logs.list_user_session_logs(client, "user-1"),
            lambda row: row["log_date"],
            True,
            lambda rows: rows,
        ),
        (
            lambda client: workout_logs.list_user_exercise_progress(
                client, "user-1", "press"
            ),
            lambda row: (row["log_date"], row["created_at"]),
            False,
            lambda rows: [
                row for row in rows if row["exercise_id"] == "press"
            ],
        ),
    ],
)
def test_log_list_reads_all_pages_without_gaps_or_reordering(
    row_count, loader, sort_key, reverse, filter_rows
):
    rows = _make_logs(row_count)
    expected = sorted(filter_rows(rows), key=sort_key, reverse=reverse)
    client = CappedClient(rows)

    result = loader(client)

    assert [row["id"] for row in result.data] == [
        row["id"] for row in expected
    ]
    assert len(result.data) == len(expected)
    assert client.offsets == [*range(0, len(expected), client.row_cap), len(expected)]


def _database_dashboard_summary(rows):
    grouped = {}
    for row_index, row in enumerate(rows):
        date_value = row["log_date"]
        category = normalize_exercise_category(
            row.get("exercises", {}).get("category")
        )
        day = grouped.setdefault(
            date_value,
            {"volume": 0.0, "categories": {}, "first_seen": {}},
        )
        day["categories"][category] = day["categories"].get(category, 0) + 1
        day["first_seen"].setdefault(category, row_index)
        if category != CARDIO_CATEGORY:
            day["volume"] += float(row.get("weight") or 0) * float(
                row.get("reps") or 0
            )

    result = []
    for date_value, day in sorted(grouped.items(), reverse=True):
        category = min(
            day["categories"],
            key=lambda key: (
                -day["categories"][key],
                day["first_seen"][key],
                key,
            ),
        )
        volume = day["volume"]
        result.append({
            "date": date_value,
            "total_volume": int(volume) if volume.is_integer() else volume,
            "category": category,
        })
    return {"sessions": result, "total_days_exercised": len(result)}


@pytest.mark.parametrize(
    "rows",
    [
        [],
        [
            {
                "id": "c1",
                "log_date": "2026-01-03",
                "created_at": "2026-01-03T12:00:00+00:00",
                "weight": None,
                "reps": None,
                "exercises": {"category": "Cardio"},
            },
            {
                "id": "p1",
                "log_date": "2026-01-03",
                "created_at": "2026-01-03T11:00:00+00:00",
                "weight": 50,
                "reps": 8,
                "exercises": {"category": "Push"},
            },
        ],
        [
            {
                "id": "c1",
                "log_date": "2026-01-03",
                "created_at": "2026-01-03T12:00:00+00:00",
                "weight": None,
                "reps": None,
                "exercises": {"category": "Cardio"},
            },
            {
                "id": "p1",
                "log_date": "2026-01-03",
                "created_at": "2026-01-03T11:00:00+00:00",
                "weight": 50,
                "reps": 8,
                "exercises": {"category": "Push"},
            },
            {
                "id": "p2",
                "log_date": "2026-01-03",
                "created_at": "2026-01-03T10:00:00+00:00",
                "weight": 30,
                "reps": 5,
                "exercises": {"category": "Push"},
            },
            {
                "id": "c2",
                "log_date": "2026-01-03",
                "created_at": "2026-01-03T09:00:00+00:00",
                "weight": None,
                "reps": None,
                "exercises": {"category": "Cardio"},
            },
        ],
    ],
    ids=["empty", "strength-cardio", "same-day-category-tie"],
)
def test_dashboard_rpc_output_matches_legacy_summary(rows, monkeypatch):
    ordered_rows = sorted(
        rows,
        key=lambda row: (row["log_date"], row["created_at"]),
        reverse=True,
    )
    expected = sessions.build_dashboard_summary(ordered_rows)
    rpc_summary = _database_dashboard_summary(ordered_rows)
    assert rpc_summary == expected

    monkeypatch.setattr(
        sessions.workout_logs,
        "get_user_dashboard_summary",
        lambda _client: SimpleNamespace(data=rpc_summary),
    )
    monkeypatch.setitem(
        app.dependency_overrides,
        get_current_user_context,
        lambda: (object(), SimpleNamespace(id="user-1")),
    )

    response = TestClient(app).get("/api/workout-dashboard")

    assert response.status_code == 200
    assert response.json() == expected


def test_large_history_and_progress_summaries_match_full_row_results():
    rows = _make_logs(1207)
    expected_history_order = sorted(
        rows,
        key=lambda row: row["log_date"],
        reverse=True,
    )
    client = CappedClient(rows)

    history_rows = workout_logs.list_user_session_logs(client, "user-1").data

    assert sessions.build_session_summary(history_rows) == (
        sessions.build_session_summary(expected_history_order)
    )

    progress_rows = workout_logs.list_user_exercise_progress(
        client, "user-1", "press"
    ).data
    expected_progress_rows = sorted(
        [row for row in rows if row["exercise_id"] == "press"],
        key=lambda row: (row["log_date"], row["created_at"]),
    )

    assert sessions.build_progress_series(progress_rows) == (
        sessions.build_progress_series(expected_progress_rows)
    )
