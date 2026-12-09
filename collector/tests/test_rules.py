from datetime import date, datetime, timedelta, timezone

import pytest

from aria.adapters import arpat, arpat_validato, sensorcommunity
from aria.events import StationDay, build_events
from aria.geo import Place, assign_place, distance_km
from aria.main import arpat_since
from aria.qc import Sample, flag_samples
from aria.rollup import Daily, day_local, day_start_utc, hours_in_day, place_day, station_day

T0 = datetime(2026, 1, 10, tzinfo=timezone.utc)


def flags_of(samples):
    return [flag_samples(samples)[(s.station_id, s.ts_utc, s.pollutant)] for s in samples]


def series(values, pollutant="pm10"):
    return [Sample("a", T0 + timedelta(hours=i), pollutant, v) for i, v in enumerate(values)]


def test_range_flags():
    assert flags_of(series([-0.1, 0.0, 1000.0, 1000.1])) == [["suspect"], [], [], ["suspect"]]
    assert flags_of(series([1500.0], "no2")) == [[]]


def test_null_is_not_zero():
    assert flags_of(series([None] * 8)) == [[]] * 8
    d = station_day(date(2026, 1, 10), [(T0, None, [])], daily_source=False)
    assert d.mean is None and d.sample_count == 0


def test_pm25_over_pm10_ratio():
    over = [Sample("a", T0, "pm10", 20.0), Sample("a", T0, "pm25", 23.1)]
    assert flags_of(over) == [["suspect"], ["suspect"]]
    edge = [Sample("a", T0, "pm10", 20.0), Sample("a", T0, "pm25", 20.0 * 1.15)]
    assert flags_of(edge) == [[], []]
    # stazioni o istanti diversi non si confrontano
    other = [Sample("a", T0, "pm10", 10.0), Sample("b", T0, "pm25", 50.0),
             Sample("a", T0 + timedelta(minutes=1), "pm25", 50.0)]
    assert flags_of(other) == [[], [], []]


def test_stuck_needs_six_consecutive():
    assert all(f == [] for f in flags_of(series([7.0] * 5 + [8.0])))
    assert flags_of(series([7.0] * 6 + [8.0])) == [["stuck"]] * 6 + [[]]
    assert all(f == [] for f in flags_of(series([7.0] * 3 + [None] + [7.0] * 3)))


def test_stuck_ignores_input_order():
    assert flags_of(list(reversed(series([7.0] * 6)))) == [["stuck"]] * 6


def test_humid_bias_at_85():
    s = [Sample("a", T0, "pm10", 10.0, 84.9), Sample("b", T0, "pm10", 10.0, 85.0)]
    assert flags_of(s) == [[], ["humid_bias"]]


def day_samples(day, hours, value=10.0, flags=()):
    start = day_start_utc(day)
    return [(start + timedelta(hours=i), value, list(flags)) for i in range(hours)]


def test_coverage_threshold_75():
    day = date(2026, 1, 10)
    assert station_day(day, day_samples(day, 18), False).qc_status == "valid"
    low = station_day(day, day_samples(day, 17), False)
    assert low.qc_status == "low_coverage" and low.coverage_pct == 70.8


def test_excluded_flags_do_not_count_but_humid_does():
    day = date(2026, 1, 10)
    assert station_day(day, day_samples(day, 24, flags=["suspect"]), False).sample_count == 0
    assert station_day(day, day_samples(day, 24, flags=["stuck"]), False).sample_count == 0
    assert station_day(day, day_samples(day, 24, flags=["humid_bias"]), False).qc_status == "valid"


def test_hourly_means_weigh_equally():
    day = date(2026, 1, 10)
    start = day_start_utc(day)
    samples = [(start + timedelta(minutes=m), 10.0, []) for m in (0, 10, 20, 30)]
    samples.append((start + timedelta(hours=1), 30.0, []))
    assert station_day(day, samples, False).mean == 20.0


def test_daily_source_expects_one_value():
    d = station_day(date(2026, 1, 10), [(T0, 23.0, [])], daily_source=True)
    assert d == Daily(23.0, 1, 100.0, "valid")


def test_rome_day_boundaries():
    assert day_local(datetime(2026, 1, 10, 23, 30, tzinfo=timezone.utc)) == date(2026, 1, 11)
    assert day_local(datetime(2026, 7, 10, 21, 59, tzinfo=timezone.utc)) == date(2026, 7, 10)
    assert day_local(datetime(2026, 7, 10, 22, 0, tzinfo=timezone.utc)) == date(2026, 7, 11)


def test_dst_spring_forward_23_hours():
    day = date(2026, 3, 29)
    assert hours_in_day(day) == 23
    assert day_start_utc(day) == datetime(2026, 3, 28, 23, tzinfo=timezone.utc)
    samples = day_samples(day, 23)
    assert {day_local(ts) for ts, _, _ in samples} == {day}
    assert station_day(day, samples, False).coverage_pct == 100.0
    assert station_day(day, samples[:17], False).qc_status == "low_coverage"  # 17/23 = 73.9%
    assert station_day(day, samples[:18], False).qc_status == "valid"


def test_dst_fall_back_25_hours():
    day = date(2026, 10, 25)
    assert hours_in_day(day) == 25
    assert day_start_utc(day) == datetime(2026, 10, 24, 22, tzinfo=timezone.utc)
    samples = day_samples(day, 25)
    assert {day_local(ts) for ts, _, _ in samples} == {day}
    assert station_day(day, samples, False).coverage_pct == 100.0
    assert station_day(day, samples[:18], False).qc_status == "low_coverage"  # 72%
    assert station_day(day, samples[:19], False).qc_status == "valid"


def test_place_mean_uses_only_valid_stations():
    ok, bad = Daily(20.0, 24, 100.0, "valid"), Daily(500.0, 2, 8.3, "low_coverage")
    assert place_day([ok, bad]).mean == 20.0
    assert place_day([bad]).qc_status == "low_coverage"


PLACES = [Place("a", 43.90, 11.00, 4.0), Place("b", 43.90, 11.10, 8.0)]


def test_radius_assignment():
    assert 7.9 < distance_km(43.90, 11.00, 43.90, 11.10) < 8.2
    assert assign_place(43.90, 11.01, PLACES) == "a"  # entrambi lo contengono: vince il più vicino
    # più vicino ad "a" ma fuori dal suo raggio: va a "b", che lo contiene
    assert distance_km(43.943, 11.01, 43.90, 11.00) > 4
    assert assign_place(43.90, 11.052, PLACES) == "b"
    assert assign_place(44.50, 11.00, PLACES) is None


def sc_item(loc_id, indoor, values, lat="43.9001", stype="SDS011", ts="2026-01-10 10:00:00"):
    return {"location": {"id": loc_id, "indoor": indoor, "latitude": lat, "longitude": "11.0001"},
            "sensor": {"sensor_type": {"name": stype}}, "timestamp": ts,
            "sensordatavalues": [{"value_type": k, "value": v} for k, v in values.items()]}


def test_sensorcommunity_drops_indoor_and_far_nodes():
    items = [
        sc_item(1, 0, {"P1": "12.5", "P2": "bad"}),
        sc_item(1, 0, {"humidity": "90"}, stype="BME280", ts="2026-01-10 10:01:00"),
        sc_item(2, 1, {"P1": "3"}),
        sc_item(3, 0, {"P1": "3"}, lat="45.0"),
    ]
    stations, rows = sensorcommunity.parse(items, PLACES)
    assert list(stations) == ["sc-1"]
    values = {r[2]: (r[3], r[4]) for r in rows}
    assert values == {"pm10": (12.5, 90.0), "pm25": (None, 90.0)}


def test_arpat_parsing():
    daily = arpat.parse_daily([
        {"data_osservazione": "2026-07-01", "inquinante": "PM10", "valore": "n.d."},
        {"data_osservazione": "2026-07-01", "inquinante": "NO2", "valore": "76"},  # massimo orario: ignorato
    ], "s")
    assert daily == [("s", datetime(2026, 6, 30, 22, tzinfo=timezone.utc), "pm10", None, None)]
    hourly = arpat.parse_hourly([{"data_ora_osservazione": "2026-01-10T00:00", "inquinante": "NO2", "valore": 5}], "s")
    assert hourly[0][1] == datetime(2026, 1, 9, 23, tzinfo=timezone.utc)


def row(station, tier, mean, pollutant="pm10"):
    return StationDay(date(2026, 1, 10), station, "p", tier, pollutant, mean)


def test_civic_episode_needs_two_nodes():
    assert [e.type for e in build_events([row("a", "civic", 60)])] == ["nodo_singolo"]
    assert [e.type for e in build_events([row("a", "civic", 60), row("b", "civic", 20)])] == ["nodo_singolo"]
    assert [e.type for e in build_events([row("a", "civic", 60), row("b", "civic", 46)])] == ["episodio_locale"]


def test_official_events_are_per_station_and_never_merged_with_civic():
    events = build_events([row("o1", "official", 51), row("o2", "official", 47), row("c", "civic", 90)])
    assert sorted((e.type, e.station_ids) for e in events) == [
        ("nodo_singolo", ("c",)), ("sopra_ue2030", ("o2",)), ("superamento_legge", ("o1",))]


def test_arpat_bulletin_only_for_unvalidated_years():
    today = date(2026, 12, 8)
    assert arpat_since(today, False) == date(2025, 1, 1)
    assert arpat_since(today, True) == date(2026, 11, 24)
    assert arpat_since(today, True, full=False) == date(2026, 12, 6)


PM_HEADER = "STAZIONE;PARAMETRO;DATA (formato AAAAMMGG);MEDIA GIORNALIERA IN µg/m³ A TEMP. AMBIENTE;VALIDITA' (1=valido)"
NO2_HEADER = ("STAZIONE;PARAMETRO;DATA (formato AAAAMMGG);ORA FINE MISURA (solare);MEDIA ORARIA IN µg/m³ A 20 °C;"
              "VALIDITA' (1=valido, 0=invalido)")


def test_validated_csv_keeps_only_valid_values():
    rows = arpat_validato.parse_csv(
        f"{PM_HEADER}\nS;PM10;20240101;26;1\nS;PM10;20240102;nan;0\nS;PM10;20240103;99;0\n", "pm10", "s")
    assert [r[3] for r in rows] == [26.0, None, None]
    assert rows[0][1] == datetime(2023, 12, 31, 23, tzinfo=timezone.utc)


def test_validated_hour_is_end_of_measure_in_solar_time():
    rows = arpat_validato.parse_csv(f"{NO2_HEADER}\nS;NO2;20240701;1;11;1\nS;NO2;20240701;24;12;1\n", "no2", "s")
    assert [r[1].astimezone(timezone.utc) for r in rows] == [
        datetime(2024, 6, 30, 23, tzinfo=timezone.utc), datetime(2024, 7, 1, 22, tzinfo=timezone.utc)]


def test_validated_unexpected_format_fails():
    with pytest.raises(ValueError):
        arpat_validato.parse_csv("STAZIONE;ALTRO\nS;1\n", "pm10", "s")
    with pytest.raises(ValueError):  # unità diversa
        arpat_validato.parse_csv(PM_HEADER.replace("µg/m³", "ppb") + "\n", "pm10", "s")


def test_validated_links_from_index_page():
    html = '<a href="https://www.arpat.toscana.it/app/uploads/2026/05/PT_DATI_QA_2025_CSV.zip">x</a>' \
           '<a href="https://example.org/PT_DATI_QA_2024_CSV.zip">no</a>'
    assert list(arpat_validato.parse_links(html)) == [("PT", 2025)]


def arpat_station(code, comune, province, zone, rete="REGIONALE"):
    return {"stazione": code, "comune": comune, "provincia": province, "zona_omogenea": zone, "rete": rete,
            "tipo_zona": "URBANA", "tipo_stazione": "FONDO", "wgs84_lat": 43.9, "wgs84_long": 11.0}


def test_arpat_stations_by_province_or_zone():
    places = [("it-pt-montecatini-terme", "MONTECATINI-TERME", "PT", "Zona A"),
              ("it-po-prato", "PRATO", "PO", "Zona B")]
    found = arpat.select_stations([
        arpat_station("PO-ROMA", "PRATO", "PRATO", "Zona B"),
        arpat_station("LU-X", "LUCCA", "LUCCA", "Zona A"),            # fuori provincia, stessa zona
        arpat_station("GR-X", "GROSSETO", "GROSSETO", "Zona C"),      # fuori da tutto
        arpat_station("PO-AUTO", "PRATO", "PRATO", None, "AUTOLABORATORI"),
        arpat_station("PO-O3", "PRATO", "PRATO", "Zona B", "REGIONALE_OZONO"),
    ], places)
    assert [(s["name"], s["place_id"], s["province_code"]) for s in found] == [
        ("PO-ROMA", "it-po-prato", "PO"), ("LU-X", None, "LU")]


def test_latest_values_keep_only_known_stations_with_a_value():
    items = [
        {"data_ora_osservazione": "2026-12-08T23:00", "stazione": "PO-ROMA", "inquinante": "NO2", "valore": 33,
         "unita_di_misura": "µg/m3"},
        {"data_ora_osservazione": "2026-12-08T23:00", "stazione": "PO-ROMA", "inquinante": "O3", "valore": None,
         "unita_di_misura": "µg/m3"},
        {"data_ora_osservazione": "2026-12-08T23:00", "stazione": "XX-ALTRA", "inquinante": "NO2", "valore": 1,
         "unita_di_misura": "µg/m3"},
    ]
    rows = arpat.parse_latest(items, {"PO-ROMA"})
    assert rows == [("arpat-PO-ROMA", "NO2", datetime(2026, 12, 8, 22, tzinfo=timezone.utc), 33.0, "µg/m3")]
