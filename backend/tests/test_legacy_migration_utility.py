import csv

from scripts.migrate_legacy_data import event_time, parse_time, validate_source


def write_tab(directory, name, rows):
    path = directory / f"{name}.csv"
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def test_legacy_export_validation_accepts_complete_synthetic_snapshot(tmp_path):
    write_tab(
        tmp_path,
        "Guild_Master",
        [
            {
                "GuildId": "G-1",
                "GuildName": "Forest Guild",
                "DisplayName": "Forest Guild",
                "Status": "active",
                "SortOrder": "1",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Config",
        [
            {
                "Config_Key": "gameplay.xp_per_km",
                "Config_Value": "10",
                "Data_Type": "integer",
                "Active": "true",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Level_Master",
        [{"Level": "1", "Level_Name": "Runner", "Required_Total_XP": "0", "Active": "true"}],
    )
    write_tab(
        tmp_path,
        "Quest_Master",
        [
            {
                "Quest_ID": "Q-1",
                "Quest_Name": "Daily Run",
                "Quest_Type": "distance",
                "Target_Value": "5",
                "Unit": "km",
                "Reward_XP": "10",
                "Period_Type": "daily",
                "Active": "true",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Participants",
        [
            {
                "NIK": "000123",
                "Nickname": "RUNNER",
                "Division_Guild": "Forest Guild",
                "Status": "active",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Activities",
        [
            {
                "ActivityId": "A-1",
                "NIK": "000123",
                "StartTime": "2026-12-24T07:00:00+07:00",
                "EndTime": "2026-12-24T07:30:00+07:00",
                "DurationSec": "1800",
                "DistanceKm": "5",
                "Status": "accepted",
                "Source": "gps",
            }
        ],
    )
    write_tab(
        tmp_path,
        "User_Stats",
        [
            {
                "NIK": "000123",
                "TotalActivities": "1",
                "TotalDistanceKm": "5",
                "TotalDurationSec": "1800",
                "TotalXP": "50",
                "CurrentLevel": "1",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Quest_Claims",
        [
            {
                "ClaimId": "C-1",
                "NIK": "000123",
                "QuestId": "Q-1",
                "RewardXP": "10",
                "Status": "claimed",
                "ClaimedAt": "2026-12-24T08:00:00+07:00",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Attendance_Event_Master",
        [
            {
                "EventId": "E-1",
                "EventName": "Synthetic Event",
                "EventDate": "2026-12-24",
                "StartTime": "07:00",
                "EndTime": "08:00",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Attendance_Reward_Master",
        [{"RewardType": "BASE", "Milestone": "1", "XP": "25", "Status": "active"}],
    )
    write_tab(
        tmp_path,
        "Attendance_Records",
        [
            {
                "AttendanceId": "AR-1",
                "EventId": "E-1",
                "NIK": "000123",
                "CheckInAt": "2026-12-24T07:05:00+07:00",
                "Status": "valid",
            }
        ],
    )
    write_tab(tmp_path, "Strava_Athlete_Map", [{"AthleteId": "athlete-1", "NIK": "000123"}])

    report = validate_source(tmp_path)

    assert report.errors == []
    assert report.quarantine == {}
    assert report.counts["Participants"] == 1
    assert report.source["Participants"][0]["NIK"] == "000123"


def test_legacy_export_validation_quarantines_duplicates_and_orphans(tmp_path):
    write_tab(
        tmp_path,
        "Guild_Master",
        [
            {
                "GuildId": "G-1",
                "GuildName": "Forest",
                "DisplayName": "Forest",
                "Status": "active",
                "SortOrder": "1",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Config",
        [{"Config_Key": "x", "Config_Value": "1", "Data_Type": "integer", "Active": "true"}],
    )
    write_tab(
        tmp_path,
        "Level_Master",
        [{"Level": "1", "Level_Name": "Runner", "Required_Total_XP": "0", "Active": "true"}],
    )
    write_tab(
        tmp_path,
        "Quest_Master",
        [
            {
                "Quest_ID": "Q-1",
                "Quest_Name": "Run",
                "Quest_Type": "distance",
                "Target_Value": "1",
                "Unit": "km",
                "Reward_XP": "1",
                "Period_Type": "daily",
                "Active": "true",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Participants",
        [
            {"NIK": "000123", "Nickname": "A", "Division_Guild": "Forest", "Status": "active"},
            {"NIK": "000123", "Nickname": "B", "Division_Guild": "Forest", "Status": "active"},
        ],
    )
    write_tab(
        tmp_path,
        "Activities",
        [
            {
                "ActivityId": "A-1",
                "NIK": "999999",
                "StartTime": "bad",
                "EndTime": "bad",
                "DurationSec": "0",
                "DistanceKm": "0",
                "Status": "accepted",
                "Source": "gps",
            }
        ],
    )
    write_tab(
        tmp_path,
        "User_Stats",
        [
            {
                "NIK": "000123",
                "TotalActivities": "0",
                "TotalDistanceKm": "0",
                "TotalDurationSec": "0",
                "TotalXP": "0",
                "CurrentLevel": "1",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Quest_Claims",
        [
            {
                "ClaimId": "C-1",
                "NIK": "999999",
                "QuestId": "missing",
                "RewardXP": "1",
                "Status": "claimed",
                "ClaimedAt": "bad",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Attendance_Event_Master",
        [
            {
                "EventId": "E-1",
                "EventName": "Event",
                "EventDate": "2026-12-24",
                "StartTime": "07:00",
                "EndTime": "08:00",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Attendance_Reward_Master",
        [{"RewardType": "BASE", "Milestone": "1", "XP": "1", "Status": "active"}],
    )
    write_tab(
        tmp_path,
        "Attendance_Records",
        [
            {
                "AttendanceId": "AR-1",
                "EventId": "E-1",
                "NIK": "999999",
                "CheckInAt": "bad",
                "Status": "valid",
            }
        ],
    )
    write_tab(
        tmp_path,
        "Strava_Athlete_Map",
        [{"AthleteId": "athlete-1", "NIK": "999999"}, {"AthleteId": "athlete-1", "NIK": "000123"}],
    )

    report = validate_source(tmp_path)

    assert "DUPLICATE_NIK" in report.quarantine
    assert "DUPLICATE_ACTIVITY_ID" not in report.quarantine
    assert report.quarantine["ORPHAN_ACTIVITY_PARTICIPANT"] == 1
    assert report.quarantine["INVALID_ACTIVITY_DATE"] == 1
    assert report.quarantine["DUPLICATE_STRAVA_ATHLETE_ID"] == 1


def test_excel_serial_dates_are_normalized_with_jakarta_business_time():
    assert parse_time("46015") is not None
    assert event_time({"EventDate": "46015", "StartTime": "0.2916666667"}, "StartTime") is not None
