/**
 * RF 이슈관리(dss-trouble)의 출장 일정을 달력에 띄우는 길 검사.  npm run test:trips
 *
 * 🔴 **서버도 DB 도 망도 없이 돈다.** 저쪽을 실제로 두드리지 않는다 — `fetch` 를
 * 이 검사가 갈아 끼워, 「죽었을 때」·「거절했을 때」·「답이 이상할 때」를 말로가
 * 아니라 실제로 돌려 본다. 브라우저도 열지 않는다.
 *
 * ── 무엇을 지키는가 (쓰는 분이 정한 것 + 이 조각의 전제) ──────────────────
 *   ① 🔴 **빈 칸은 줄 자체가 안 보인다.** 한 줄에 쓰이는 칸이 구분마다 다르고
 *        나머지는 빈 글자로 오므로, 안 거르면 「제품명: 」만 줄줄이 선다.
 *   ② 🔴 **OVERSEAS 면 이름이 갈린다** — 거래처→방문처, 납품자→출장자,
 *        날짜→출발일. 같은 칸을 다른 이름으로 쓰는 것이라(저쪽 app.js:1865-1868)
 *        틀려도 오류가 안 나고 **그냥 틀린 글자**가 된다.
 *   ③ 기간에 걸친 건이 **날마다** 뜬다(양 끝 포함, 화면 범위로 자른다).
 *   ④ 🔴 **RF 가 죽어도 달력은 산다. 그런데 조용히 비지도 않는다** —
 *        「없다」와 「못 물어봤다」가 화면에서 갈린다.
 *   ⑤ 딱지 글자가 폭 예산 안이다(휴가 딱지와 **같은 처방**을 쓴다).
 *   ⑥ 🔴 사람 이름·거래처·자격이 **로그에 안 찍힌다.**
 *
 * ── 🔴 소스 글자로 재는 자리는 주석을 먼저 걷어낸다 ───────────────────────
 * 고친 자리에 까닭이 길게 적혀 있고 거기에 함수 이름도 클래스 이름도 나온다.
 * 주석이 코드 대신 걸리면 「있어야 한다」 쪽이 **주석만으로 영영 통과한다**
 * (test-calendar-width.ts 와 같은 처방).
 *
 * 🔴 왜 전부 main() 안에 있나: 이 저장소의 검사는 tsx 가 CJS 로 돌려
 * (package.json 에 type:module 이 없다) 최상위 await 을 쓸 수 없다.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// 🔴 .env.local 을 읽지 않는다. 이 검사는 여기 적힌 값으로만 돈다 —
//    진짜 자격이 검사에 섞이면 「자격이 로그에 안 찍힌다」가 **진짜 값으로**
//    돌아가고, 그 값이 검사 출력에 실릴 길이 생긴다(이웃 검사들과 같은 처방).
const BASE = "http://127.0.0.1:7331";
const TOKEN = "검사용-가짜-자격-0123456789abcdef";
process.env.TRIPS_API_BASE_URL = BASE;
process.env.TRIPS_API_TOKEN = TOKEN;

import { calendarWeeks, monthEnd, monthStart } from "../src/lib/dates";
import { fetchTrips } from "../src/lib/trips/client";
import {
  MAX_TRIP_LANES,
  TRIPS_NOT_CONFIGURED_NOTICE,
  TRIPS_UNREACHABLE_NOTICE,
  TRIP_BAR_HEIGHT,
  TRIP_BAR_INSET,
  TRIP_BAR_LANE,
  TRIP_CHIP,
  TRIP_FEED_FIELDS,
  TRIP_OVERSEAS_CHIP,
  customerLabel,
  dateLabel,
  delivererLabel,
  hiddenTripCountOn,
  tripBarRowCount,
  normalizeTripRow,
  readTripsPayload,
  tripBarClass,
  tripBarStyle,
  tripBarText,
  tripColor,
  tripDetailLines,
  tripFeedNotice,
  tripLaneReserveStyle,
  tripPeriodLabel,
  tripRunKey,
  tripRuns,
  tripTypeLabel,
  tripWeeksOf,
  tripsByDay,
  visibleTripBars,
  type TripBar,
  type TripRow,
  type TripWeek,
} from "../src/lib/trips/feed";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}
async function checkAsync(name: string, fn: () => Promise<void>) {
  await fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

/**
 * 🔴 `new URL(…)` 로 폴더를 이어 붙이지 않는다 — 이 저장소에는 `(internal)` 같은
 *    괄호 폴더가 있어 퍼센트로 둔갑하면 **읽기가 조용히 실패한다.**
 */
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const read = (relative: string): string => readFileSync(join(ROOT, relative), "utf8");

/** 주석을 걷어낸 코드만. */
function codeOnly(source: string): string {
  const out = source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  assert.ok(out.trim().length > 0, "주석을 떼고 나니 아무것도 안 남았다 — 떼는 규칙이 더는 안 맞는다");
  return out;
}

/* ------------------------------------------------------------------ */
/* 검사용 줄 — 🔴 실제 거래처·사람 이름을 적지 않는다(공개 저장소다)      */
/* ------------------------------------------------------------------ */

/** 저쪽이 보내는 모양 그대로: 칸 열여섯이 다 있고, 없는 값은 **빈 글자**다. */
function feedRow(over: Record<string, string>): Record<string, string> {
  const row: Record<string, string> = {};
  for (const field of TRIP_FEED_FIELDS) row[field] = "";
  return { ...row, ...over };
}

const RF_ROW = feedRow({
  id: "t-rf-1",
  type: "RF",
  date: "2026-12-03",
  customer: "가나전자",
  site: "1공장",
  product: "RFK300FH",
  lot: "LN-001",
  serial: "SN-001",
  deliverer: "홍길동",
  memo: "교체",
});

const OVERSEAS_ROW = feedRow({
  id: "t-ovs-1",
  type: "OVERSEAS",
  date: "2026-12-05",
  endDate: "2026-12-08",
  customer: "다라상사 본사",
  deliverer: "김철수",
  place: "오사카",
  purpose: "교육",
  memo: "항공편 미정",
});

const trip = (row: Record<string, string>): TripRow => {
  const t = normalizeTripRow(row);
  assert.ok(t, "검사용 줄이 버려졌다 — 줄을 만드는 쪽이 먼저 틀렸다");
  return t;
};

/**
 * 2026년 12월 달력이 **실제로 그리는 주들**(앞뒤 달의 가장자리 주까지).
 * 🔵 요일 실측: 12-01 화 · 12-03 목 · 12-05 토 · 12-06 일 · 12-07 월
 * 🔵 주 경계: 첫 주 11-29(일)~12-05(토) · 둘째 주 12-06(일)~12-12(토)
 */
const WEEKS = calendarWeeks("2026-12");
const CAL_FROM = WEEKS[0][0];
const CAL_TO = WEEKS[WEEKS.length - 1][6];

/** 그 날이 든 주의 막대 묶음. */
const weekOf = (rows: TripRow[], day: string): TripWeek | undefined => {
  const week = WEEKS.find((w) => w.includes(day));
  assert.ok(week, `${day} 가 2026년 12월 달력에 없다 — 검사용 날짜를 잘못 골랐다`);
  return tripWeeksOf(rows, WEEKS).get(week[0]);
};

/** 그 날을 **덮는** 막대들(그 날에서 시작하지 않아도 된다). */
const barsOn = (rows: TripRow[], day: string): TripBar[] =>
  (weekOf(rows, day)?.bars ?? []).filter((bar) => bar.days.includes(day));

/** 그 날을 덮는 막대 하나(하나가 아니면 멈춘다). */
const barOn = (rows: TripRow[], day: string): TripBar => {
  const bars = barsOn(rows, day);
  assert.equal(bars.length, 1, `${day} 에 막대가 ${bars.length}개다`);
  return bars[0];
};

/* ------------------------------------------------------------------ */
/* fetch 갈아 끼우기 · 로그 가로채기                                     */
/* ------------------------------------------------------------------ */

type FetchCall = { url: string; init: Record<string, unknown> };

async function withStubbedFetch<T>(
  handler: (call: FetchCall) => Promise<Response>,
  run: (calls: FetchCall[]) => Promise<T>,
): Promise<T> {
  const calls: FetchCall[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: unknown, init: Record<string, unknown> = {}) => {
    const call = { url: String(input), init };
    calls.push(call);
    return handler(call);
  }) as unknown as typeof fetch;
  try {
    return await run(calls);
  } finally {
    globalThis.fetch = real;
  }
}

async function withCapturedErrors<T>(run: () => Promise<T>): Promise<{ value: T; logs: string }> {
  const real = console.error;
  const lines: string[] = [];
  console.error = (...args: unknown[]) => {
    lines.push(args.map((a) => String(a)).join(" "));
  };
  try {
    const value = await run();
    return { value, logs: lines.join("\n") };
  } finally {
    console.error = real;
  }
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/* ------------------------------------------------------------------ */

async function main() {
  const PAGE = "src/app/(internal)/page.tsx";
  const page = codeOnly(read(PAGE));
  const feedSource = read("src/lib/trips/feed.ts");

  /* ---------------------------------------------------------------- */
  /* ① 🔴 빈 칸은 줄 자체가 안 보인다                                   */
  /* ---------------------------------------------------------------- */

  check("① 🔴 빈 글자인 칸은 **줄이 아예 없다** — RF 줄에 장소·목적·품명/규격이 안 선다", () => {
    const lines = tripDetailLines(trip(RF_ROW));
    const labels = lines.map((l) => l.label);
    // 🔵 먼저 「무엇을 재고 있는지」를 못 박는다 — 빈 목록이면 아래 단언이 공짜로 통과한다
    assert.ok(labels.length >= 5, `잴 줄이 모자란다(${labels.join(" · ")})`);
    for (const line of lines) assert.notEqual(line.value, "", `${line.label} 줄이 빈 값으로 섰다`);
    for (const gone of ["장소", "목적", "품명 / 규격", "길이", "수량"]) {
      assert.ok(!labels.includes(gone), `RF 줄에 빈 칸 「${gone}」이 섰다`);
    }
  });

  check("① 값이 있는 칸은 **빠짐없이** 선다", () => {
    const got = new Map(tripDetailLines(trip(RF_ROW)).map((l) => [l.label, l.value]));
    assert.equal(got.get("제품명"), "RFK300FH");
    assert.equal(got.get("L/N"), "LN-001");
    assert.equal(got.get("S/N"), "SN-001");
    assert.equal(got.get("거래처"), "가나전자");
    assert.equal(got.get("사이트"), "1공장");
    assert.equal(got.get("비고"), "교체");
  });

  check("① 🔵 차례가 쓰는 분이 정한 그대로다 (2026-12-02)", () => {
    // 제품명 · L/N · S/N · 거래처(방문처) · 사이트 · 품명/규격 · 길이 · 수량 · 장소 · 목적 · 비고
    const full = trip(
      feedRow({
        type: "CABLE",
        date: "2026-12-03",
        customer: "가나전자",
        site: "1공장",
        product: "제품",
        lot: "LN",
        serial: "SN",
        spec: "RG-214",
        length: "5m",
        qty: "2",
        place: "장소",
        purpose: "목적",
        memo: "비고",
        deliverer: "홍길동",
      }),
    );
    assert.deepEqual(
      tripDetailLines(full).map((l) => l.label),
      ["제품명", "L/N", "S/N", "거래처", "사이트", "품명 / 규격", "길이", "수량", "장소", "목적", "비고"],
    );
  });

  check("① 🔴 거래처와 방문처는 **같은 칸이라 하나만** 뜬다", () => {
    for (const row of [RF_ROW, OVERSEAS_ROW]) {
      const labels = tripDetailLines(trip(row)).map((l) => l.label);
      const both = labels.filter((l) => l === "거래처" || l === "방문처");
      assert.equal(both.length, 1, `거래처/방문처 줄이 ${both.length}개다(${labels.join(" · ")})`);
    }
  });

  check("① 🔵 납품자(출장자)는 눌렀을 때의 **줄 목록에 없다** — 맨 윗줄과 딱지에 이미 있다", () => {
    const labels = tripDetailLines(trip(RF_ROW)).map((l) => l.label);
    assert.ok(!labels.includes("납품자"), "납품자가 줄 목록에도 들어가 같은 값이 두 번 보인다");
    assert.ok(page.includes("delivererLabel(t.type)"), "오른쪽 기둥에서 납품자(출장자) 이름이 사라졌다");
  });

  /* ---------------------------------------------------------------- */
  /* ② 🔴 OVERSEAS 면 이름이 갈린다                                     */
  /* ---------------------------------------------------------------- */

  check("② 🔴 거래처 → 방문처 · 납품자 → 출장자 · 날짜 → 출발일", () => {
    for (const type of ["RF", "MB", "CABLE"]) {
      assert.equal(customerLabel(type), "거래처", `${type} 의 customer 이름이 틀렸다`);
      assert.equal(delivererLabel(type), "납품자", `${type} 의 deliverer 이름이 틀렸다`);
      assert.equal(dateLabel(type), "날짜", `${type} 의 date 이름이 틀렸다`);
    }
    assert.equal(customerLabel("OVERSEAS"), "방문처");
    assert.equal(delivererLabel("OVERSEAS"), "출장자");
    assert.equal(dateLabel("OVERSEAS"), "출발일");
  });

  check("② 🔴 눌렀을 때의 줄 이름도 함께 갈린다", () => {
    const labels = tripDetailLines(trip(OVERSEAS_ROW)).map((l) => l.label);
    assert.ok(labels.includes("방문처"), `기타 출장에 방문처가 없다(${labels.join(" · ")})`);
    assert.ok(!labels.includes("거래처"), "기타 출장인데 「거래처」로 적혔다 — 틀린 글자가 그대로 나간다");
    assert.ok(labels.includes("장소") && labels.includes("목적"), "기타 출장의 장소·목적이 빠졌다");
  });

  check("② 구분 이름은 저쪽 화면의 묶음 제목 그대로다", () => {
    assert.equal(tripTypeLabel("RF"), "RF Generator");
    assert.equal(tripTypeLabel("MB"), "Matching Box");
    assert.equal(tripTypeLabel("CABLE"), "Cable");
    assert.equal(tripTypeLabel("OVERSEAS"), "기타 출장");
    // 🔴 저쪽이 구분을 하나 더 늘려도 줄을 버리지 않는다 — 「출장」으로 물러선다
    assert.equal(tripTypeLabel("SOMETHING_NEW"), "출장");
  });

  check("② 날짜 줄 이름: 하루면 날짜/출발일, 여러 날이면 **기간**", () => {
    assert.equal(tripPeriodLabel(trip(RF_ROW)), "날짜");
    assert.equal(tripPeriodLabel(trip(OVERSEAS_ROW)), "기간");
    // endDate 가 없는 기타 출장은 아직 하루짜리다
    assert.equal(tripPeriodLabel(trip(feedRow({ type: "OVERSEAS", date: "2026-12-05" }))), "출발일");
  });

  /* ---------------------------------------------------------------- */
  /* ③ 기간에 걸친 건이 날마다 뜬다                                     */
  /* ---------------------------------------------------------------- */

  check("③ 🔴 기간에 걸친 건이 **날마다** 뜬다 (양 끝 포함)", () => {
    const byDay = tripsByDay([trip(OVERSEAS_ROW)], "2026-11-29", "2027-01-02");
    const days = [...byDay.keys()].sort();
    assert.deepEqual(days, ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"]);
    for (const day of days) assert.equal(byDay.get(day)?.length, 1, `${day} 에 줄이 하나가 아니다`);
  });

  check("③ 하루짜리(RF·MB·CABLE)는 그 하루에만 — endDate 가 빈 글자다", () => {
    const byDay = tripsByDay([trip(RF_ROW)], "2026-11-29", "2027-01-02");
    assert.deepEqual([...byDay.keys()], ["2026-12-03"]);
  });

  check("③ 🔴 화면 밖은 **잘린다** — 가장자리 주를 넘어가지 않는다", () => {
    const byDay = tripsByDay([trip(OVERSEAS_ROW)], "2026-12-06", "2026-12-07");
    assert.deepEqual([...byDay.keys()].sort(), ["2026-12-06", "2026-12-07"]);
    // 아예 안 겹치면 한 칸도 없다
    assert.equal(tripsByDay([trip(OVERSEAS_ROW)], "2027-01-01", "2027-01-31").size, 0);
  });

  check("③ 🔴 주말·공휴일에도 뜬다 — 휴가(workdaysBetween)와 다른 점이다", () => {
    // 2026-12-05 는 토요일, 12-06 은 일요일이다
    const byDay = tripsByDay([trip(OVERSEAS_ROW)], "2026-12-01", "2026-12-31");
    assert.ok(byDay.has("2026-12-05"), "토요일에 출장이 안 뜬다");
    assert.ok(byDay.has("2026-12-06"), "일요일에 출장이 안 뜬다");
    assert.ok(
      !codeOnly(feedSource).includes("workdaysBetween"),
      "출장을 휴가의 평일 셈으로 펼친다 — 토요일에 떠나는 출장이 사라진다",
    );
  });

  check("③ 🔴 달력이 **그려지는 범위**로 묻는다 — 그 달 1일~말일이 아니다", () => {
    const weeks = calendarWeeks("2026-12");
    const from = weeks[0][0];
    const to = weeks[weeks.length - 1][6];
    assert.notEqual(from, monthStart("2026-12"), "가장자리 주가 없는 달을 골랐다 — 검사의 전제가 깨졌다");
    assert.notEqual(to, monthEnd("2026-12"));
    // 그 달 1일~말일로 물었다면 11월 29일의 출장이 빈칸이 된다
    const edge = trip(feedRow({ type: "RF", date: from, customer: "가나전자" }));
    assert.equal(tripsByDay([edge], from, to).size, 1);
    assert.equal(tripsByDay([edge], monthStart("2026-12"), monthEnd("2026-12")).size, 0);

    const call = page.slice(page.indexOf("Promise.all(["), page.indexOf("]);"));
    assert.ok(call.includes("fetchTrips(from, to)"), "출장을 달력과 같은 범위로·같은 자리에서 묻지 않는다");
    assert.ok(call.includes("calendarEntries(from, to, viewer)"), "휴가와 **나란히** 묻지 않는다 — 한쪽이 늦으면 다른 쪽도 늦는다");
  });

  /* ---------------------------------------------------------------- */
  /* ④ 🔴 RF 가 죽어도 달력은 살고, 그 사실이 화면에 뜬다                */
  /* ---------------------------------------------------------------- */

  await checkAsync("④ 🔴 저쪽이 죽으면 **던지지 않고** 못 가져왔다고 답한다", async () => {
    const { value, logs } = await withCapturedErrors(() =>
      withStubbedFetch(
        async () => {
          throw Object.assign(new Error("timed out"), { name: "TimeoutError" });
        },
        () => fetchTrips("2026-12-01", "2026-12-31"),
      ),
    );
    assert.equal(value.status, "unreachable");
    assert.deepEqual(value.trips, []);
    assert.ok(logs.includes("TimeoutError"), `오류의 종류가 기록에 안 남았다(${logs})`);
  });

  await checkAsync("④ 🔴 거절(401)도 **빈 목록이 아니라** 못 가져온 것이다", async () => {
    const { value, logs } = await withCapturedErrors(() =>
      withStubbedFetch(
        async () => json({ error: "invalid_token" }, 401),
        () => fetchTrips("2026-12-01", "2026-12-31"),
      ),
    );
    assert.equal(value.status, "unreachable");
    assert.ok(logs.includes("401"), "거절 상태가 기록에 안 남았다");
  });

  await checkAsync("④ 🔴 200 인데 JSON 이 아니거나 모양이 다르면 — 그것도 못 가져온 것이다", async () => {
    const notJson = await withCapturedErrors(() =>
      withStubbedFetch(
        async () => new Response("<html>로그인 화면</html>", { status: 200 }),
        () => fetchTrips("2026-12-01", "2026-12-31"),
      ),
    );
    assert.equal(notJson.value.status, "unreachable");

    for (const body of [{}, { trips: null }, { trips: "RF" }, []]) {
      const odd = await withCapturedErrors(() =>
        withStubbedFetch(
          async () => json(body),
          () => fetchTrips("2026-12-01", "2026-12-31"),
        ),
      );
      assert.equal(
        odd.value.status,
        "unreachable",
        `모양이 다른 답(${JSON.stringify(body)})이 「출장 없음」으로 흘러갔다`,
      );
    }
  });

  await checkAsync("④ 바르게 받으면 ok 다 — 🔴 **줄이 0개면 정말 없는 것**이다", async () => {
    const got = await withStubbedFetch(
      async () => json({ trips: [RF_ROW, OVERSEAS_ROW] }),
      () => fetchTrips("2026-12-01", "2026-12-31"),
    );
    assert.equal(got.status, "ok");
    assert.equal(got.trips.length, 2);

    const none = await withStubbedFetch(
      async () => json({ trips: [] }),
      () => fetchTrips("2026-12-01", "2026-12-31"),
    );
    assert.equal(none.status, "ok");
    assert.deepEqual(none.trips, []);
    assert.equal(tripFeedNotice(none.status), null, "출장이 없는 날에도 못 가져왔다는 줄이 선다");
  });

  await checkAsync("④ 🔴 설정이 없으면 **아예 안 나간다**(두드려 봐야 거절만 쌓인다)", async () => {
    const base = process.env.TRIPS_API_BASE_URL;
    const token = process.env.TRIPS_API_TOKEN;
    try {
      for (const [b, t] of [
        [undefined, token],
        [base, undefined],
        ["서버주소아님", token],
      ] as const) {
        if (b === undefined) delete process.env.TRIPS_API_BASE_URL;
        else process.env.TRIPS_API_BASE_URL = b;
        if (t === undefined) delete process.env.TRIPS_API_TOKEN;
        else process.env.TRIPS_API_TOKEN = t;

        const got = await withStubbedFetch(
          async () => {
            throw new Error("설정이 없는데 통로를 두드렸다");
          },
          (calls) =>
            fetchTrips("2026-12-01", "2026-12-31").then((feed) => {
              assert.equal(calls.length, 0, "설정이 없는데 밖으로 나갔다");
              return feed;
            }),
        );
        assert.equal(got.status, "not-configured");
      }
    } finally {
      process.env.TRIPS_API_BASE_URL = base;
      process.env.TRIPS_API_TOKEN = token;
    }
  });

  check("④ 🔴 「없다」와 「못 물어봤다」가 **다른 글자**다", () => {
    assert.equal(tripFeedNotice("ok"), null);
    assert.equal(tripFeedNotice("unreachable"), TRIPS_UNREACHABLE_NOTICE);
    assert.equal(tripFeedNotice("not-configured"), TRIPS_NOT_CONFIGURED_NOTICE);
    assert.notEqual(TRIPS_UNREACHABLE_NOTICE, TRIPS_NOT_CONFIGURED_NOTICE);
    for (const notice of [TRIPS_UNREACHABLE_NOTICE, TRIPS_NOT_CONFIGURED_NOTICE]) {
      // 🔴 「무엇이 안 보이는지」와 「무엇은 그대로인지」를 둘 다 적는다
      assert.ok(notice.includes("출장"), `안내에 무엇이 안 보이는지가 없다: ${notice}`);
      assert.ok(notice.includes("휴가"), `안내에 「휴가는 그대로」가 없다: ${notice}`);
    }
  });

  check("④ 🔴 그 한 줄이 **화면에 실제로 그려진다** — 휴가·공휴일은 그대로 그린다", () => {
    assert.ok(page.includes("tripFeedNotice(tripFeed.status)"), "화면이 「못 가져왔다」를 읽지 않는다");
    assert.ok(page.includes("{tripNotice}"), "읽어 놓고 그리지 않는다 — 조용히 빈 달력이 된다");
    assert.ok(page.includes("{tripNotice && ("), "조건 없이 늘 그린다 — 멀쩡한 날에도 경고가 선다");
    // 달력의 본업은 그대로 돈다
    assert.ok(page.includes("calendarEntries(from, to, viewer)"), "휴가를 안 읽는다");
    assert.ok(page.includes("loadHolidays(from, to)"), "공휴일을 안 읽는다");
    assert.ok(page.includes("휴가자가 없습니다"), "휴가 쪽 안내가 사라졌다");
  });

  check("④ 🔴 오른쪽 기둥은 「출장이 없습니다」라고 **말하지 않는다**", () => {
    // 못 물어본 날에 「없다」고 적으면 그 자리가 곧 거짓말이 된다. 출장은 있을 때만 선다.
    assert.ok(!page.includes("출장이 없습니다"), "못 물어본 날에도 「없다」고 말하는 자리가 생겼다");
    assert.ok(page.includes("selectedTrips.length > 0 &&"), "출장이 있을 때만 서는 조건이 사라졌다");
  });

  /* ---------------------------------------------------------------- */
  /* ⑤ 막대 — 글자와 폭 예산                                            */
  /* ---------------------------------------------------------------- */

  check("⑤ 막대 글자는 「거래처 · 납품자」(기타 출장이면 「방문처 · 출장자」)", () => {
    assert.equal(tripBarText(trip(RF_ROW)), "가나전자 · 홍길동");
    assert.equal(tripBarText(trip(OVERSEAS_ROW)), "다라상사 본사 · 김철수");
  });

  check("⑤ 🔴 막대에 **이름표를 안 붙인다** — 고정 비용은 구분자 세 글자뿐", () => {
    const row = trip(RF_ROW);
    const text = tripBarText(row);
    assert.equal(text.length, row.customer.length + row.deliverer.length + " · ".length);
    for (const label of ["거래처", "납품자", "방문처", "출장자", "출장"]) {
      assert.ok(!text.includes(label), `막대 글자에 이름표 「${label}」이 붙었다 — 하루짜리 막대에서 그만큼 잘린다`);
    }
  });

  check("⑤ 납품자가 비면 구분자도 없다 — 뒤가 잘린 것처럼 보이면 안 된다", () => {
    const text = tripBarText(trip(feedRow({ type: "RF", date: "2026-12-03", customer: "가나전자" })));
    assert.equal(text, "가나전자");
  });

  check("⑤ 🔵 둘 다 비면 구분 이름으로 물러선다 — 빈 막대(유령)를 만들지 않는다", () => {
    assert.equal(tripBarText(trip(feedRow({ type: "CABLE", date: "2026-12-03" }))), "Cable");
  });

  check("⑤ 🔴 글자도 기간도 같은 덩어리는 한 막대로 — 한 줄 = 제품 한 대라 같은 글자가 여럿 온다", () => {
    const day = "2026-12-03";
    const rows = [
      trip({ ...RF_ROW, id: "a", serial: "SN-001" }),
      trip({ ...RF_ROW, id: "b", serial: "SN-002" }),
      trip({ ...RF_ROW, id: "c", type: "CABLE", spec: "RG-214" }), // 구분은 달라도 글자·기간이 같다
      trip({ ...OVERSEAS_ROW, date: day, endDate: "" }),
    ];
    const bars = barsOn(rows, day);
    assert.equal(bars.length, 2, `막대가 ${bars.length}개다 — 똑같이 생긴 막대가 여럿 선다`);
    assert.equal(bars[0].text, "가나전자 · 홍길동");
    assert.equal(bars[0].rowCountByDay[day], 3, "묶인 줄 수가 틀렸다");
    assert.equal(bars[1].rowCountByDay[day], 1);
    // 🔵 레인이 갈린다(한 날에 둘이므로 겹친다)
    assert.deepEqual(bars.map((b) => b.lane).sort(), [0, 1]);
  });

  check("⑤ 🔴 **묶인 막대는 건수를 적는다** — 오른쪽 기둥의 「출장 n건」과 수가 맞아야 한다", () => {
    // 🔴 2026-12-02 운영에서 쓰는 분이 짚은 자리: 오른쪽은 「출장 3건」인데 달력에는
    //    막대가 둘이었다(같은 거래처·같은 납품자 두 대가 한 막대로 묶여서).
    const day = "2026-12-03"; // 🔵 RF_ROW 의 기본 날짜. 운영 사례는 12/2 였고 날짜는 상관없다.
    const rows = [
      trip({ ...RF_ROW, id: "a", serial: "SN-001" }),
      trip({ ...RF_ROW, id: "b", serial: "SN-002" }), // 같은 거래처·납품자 → 같은 막대
      trip({ ...RF_ROW, id: "c", customer: "주성엔지니어링(주)" }),
    ];
    const bars = barsOn(rows, day);
    assert.equal(bars.length, 2, "막대 수가 틀렸다 — 이 시험의 전제다(3건이 2막대)");
    const counts = bars.map(tripBarRowCount).sort();
    assert.deepEqual(counts, [1, 2], "막대가 덮는 건수를 안 센다");
    assert.equal(
      counts.reduce((a, b) => a + b, 0),
      rows.length,
      "🔴 막대들의 건수 합이 실제 줄 수와 다르다 — 오른쪽 기둥과 어긋나 보인다",
    );
  });

  check("⑤ 🔴 건수는 **그 주의 몫만** 세고, 1건이면 화면이 **안 적는다**", () => {
    // 🔵 하루짜리가 연달아도 한 막대다(⑨ 의 (나)) — 그 막대의 건수는 날마다의 합이다.
    const rows = ["2026-12-01", "2026-12-02", "2026-12-03"].map((date, i) =>
      trip({ ...RF_ROW, id: `d${i}`, date, endDate: "" }),
    );
    const week = weekOf(rows, "2026-12-02");
    assert.equal(week?.bars.length, 1, "막대가 하나로 안 묶였다 — 이 시험의 전제다");
    assert.equal(tripBarRowCount(week!.bars[0]), 3, "날마다의 줄을 다 안 센다");

    // 🔴 한 건뿐인 막대에는 수를 안 적는다 — 「1건」이 모든 막대에 붙으면 글자만 먹는다.
    const one = barsOn([trip({ ...RF_ROW, id: "only" })], "2026-12-03");
    assert.equal(tripBarRowCount(one[0]), 1);
    assert.ok(page.includes("barRows > 1 &&"), "🔴 화면이 1건일 때도 수를 적는다");
    assert.ok(page.includes("{barRows}건"), "화면이 건수를 안 그린다");
    // 🔴 이름 뒤에 그냥 붙이면 이미 잘리는 글자에 가려 영영 안 보인다 — 두 겹이어야 한다.
    assert.ok(page.includes('className="min-w-0 flex-1 truncate"'), "🔴 이름 쪽이 줄어들지 않는다");
    assert.ok(page.includes('className="ml-1 shrink-0"'), "🔴 건수 쪽이 함께 줄어든다 — 가려진다");
  });

  check("⑤ 🔴 레인 상한을 넘으면 **안 그리고 「+n건 더」**로 센다", () => {
    const day = "2026-12-03";
    const rows = ["가나", "다라", "마바", "사아", "사아"].map((customer, i) =>
      trip({ ...RF_ROW, id: `x${i}`, customer }),
    );
    const week = weekOf(rows, day);
    assert.equal(MAX_TRIP_LANES, 3);
    assert.equal(week?.bars.length, 4, "덩어리 수가 틀렸다 — 아래 셈의 전제다");
    assert.equal(week?.lanes, 3, "비워 두는 레인이 상한을 넘었다");
    assert.equal(visibleTripBars(week).length, 3, "상한을 넘은 막대를 그린다");
    assert.equal(hiddenTripCountOn(week, day), 2, "안 그린 막대가 덮은 **줄 수**를 안 센다");
    // 🔴 안 겹치는 날에는 셀 것이 없다
    assert.equal(hiddenTripCountOn(week, "2026-12-01"), 0);
    assert.ok(page.includes("+{hiddenTrips}건 더"), "접힌 수를 화면이 안 그린다");
    assert.ok(page.includes("명 더"), "휴가 쪽 「+n명 더」가 사라졌다 — 둘은 세는 것이 다르다");
  });

  check("⑤ 🔴 **휴가 딱지의 폭 처방은 한 글자도 안 건드렸다** — 막대는 다른 물건이다", () => {
    // test-calendar-width.ts 가 지키는 것은 「휴가 딱지가 칸을 밀어내지 않는다」이고,
    // 막대는 칸 **밖**으로 뻗는 물건이라 같은 자로 잴 수 없다. 그래서 저 시험은
    // 그대로 두고(21개 통과), 막대 몫은 아래에서 따로 잰다.
    const LEAVE = "block truncate rounded border px-1 py-0.5 text-[11px] md:px-1.5 md:text-xs";
    assert.ok(page.includes(`className={\`${LEAVE} \${TYPE_CHIP`), "휴가 딱지의 처방이 바뀌었다");
    assert.ok(page.includes("const MAX_CHIPS = 4"), "휴가 딱지 수가 바뀌었다");
    assert.ok(page.includes("h-28 border-b border-r border-slate-100 align-top last:border-r-0"), "칸 높이·테두리가 바뀌었다");
  });

  check("⑤ 🔴 막대가 **새 화면 폭 조건을 들여오지 않는다** — 넓은 화면이 달라진다", () => {
    const i = page.indexOf("${tripBarClass(bar)}`}");
    assert.ok(i > 0, "막대를 찾지 못했다");
    const 막대클래스 = page.slice(page.lastIndexOf("className=", i), i);
    const 조건 = 막대클래스
      .split(/[\s"`{}]+/)
      .filter((t) => /^(?:sm|md|lg|xl|2xl):/.test(t))
      .sort();
    // 🔴 달력이 이미 쓰던 둘뿐이다(test-calendar-width.ts 의 ⑤ 목록에 든 것).
    assert.deepEqual(조건, ["md:px-1.5", "md:text-xs"]);
    // 🔴 **truncate 가 바깥에서 안쪽으로 옮겨 갔다**(2026-12-02). 막대가 두 겹이 된
    //    까닭은 건수(「2건」)를 이름과 **함께 줄이면 안 되기** 때문이다 — 이름이 이미
    //    잘리고 있어서 뒤에 붙인 수가 영영 안 보였다.
    //    🔵 그래서 **검사를 줄이지 않고 셋으로 나눴다**: 바깥이 넘침을 막고(둘),
    //       안쪽 이름 칸이 말줄임을 맡는다(하나). 하나라도 빠지면 글자가 막대를 넘는다.
    for (const must of ["overflow-hidden", "whitespace-nowrap", "absolute", "pointer-events-none"]) {
      assert.ok(막대클래스.includes(must), `막대에 ${must} 가 없다`);
    }
    assert.ok(
      page.includes('className="min-w-0 flex-1 truncate"'),
      "🔴 이름 칸의 truncate 가 사라졌다 — 긴 거래처 이름이 막대 밖으로 넘친다",
    );
    // 색·모서리·자리 셈 어디에도 화면 폭 조건이 없어야 한다(거기 넣으면 위 검사를 비켜 간다)
    for (const cls of [TRIP_CHIP, TRIP_OVERSEAS_CHIP, tripBarClass({ isOverseas: true, isStart: true, isEnd: false })]) {
      assert.ok(!/(?:sm|md|lg|xl|2xl):/.test(cls), `색·모서리에 화면 폭 조건이 들어왔다: ${cls}`);
    }
    for (const value of Object.values(tripBarStyle({ span: 3, lane: 0 }, 2))) {
      assert.ok(!value.includes(":"), `자리 셈에 화면 폭 조건이 들어왔다: ${value}`);
    }
  });

  /* ---------------------------------------------------------------- */
  /* ⑥ 🔴 로그에 사람 이름·거래처·자격이 안 찍힌다                      */
  /* ---------------------------------------------------------------- */

  await checkAsync("⑥ 🔴 로그에 자격도 거래처도 사람 이름도 없다 — 남기는 것은 종류와 상태뿐", async () => {
    const seen: string[] = [];
    for (const handler of [
      async () => {
        throw Object.assign(new Error("boom"), { name: "TypeError" });
      },
      async () => json({ error: "invalid_token" }, 401),
      async () => new Response("아님", { status: 200 }),
      async () => json({ trips: [RF_ROW] }),
    ]) {
      const { logs } = await withCapturedErrors(() =>
        withStubbedFetch(handler, () => fetchTrips("2026-12-01", "2026-12-31")),
      );
      seen.push(logs);
    }
    const all = seen.join("\n");
    assert.ok(all.includes("TypeError") && all.includes("401"), `잴 기록이 비었다(${all})`);
    for (const secret of [TOKEN, "가나전자", "홍길동", "RFK300FH", "SN-001"]) {
      assert.ok(!all.includes(secret), `기록에 남으면 안 되는 값이 찍혔다: ${secret}`);
    }
    // 🔵 바르게 받은 왕복은 **아무것도 안 적는다**(적을 만한 것이 전부 업무 내용이다)
    assert.equal(seen[3], "", `정상 왕복에 기록이 남았다: ${seen[3]}`);
  });

  await checkAsync("⑥ 🔴 자격은 **머리말로만** 간다 — 주소에 실리면 기록에 그대로 남는다", async () => {
    const call = await withStubbedFetch(
      async () => json({ trips: [] }),
      (calls) => fetchTrips("2026-12-01", "2026-12-31").then(() => calls[0]),
    );
    assert.ok(call, "밖으로 나가지 않았다");
    assert.equal(call.url, `${BASE}/api/integration/trips?from=2026-12-01&to=2026-12-31`);
    assert.ok(!call.url.includes(TOKEN), "🔴 자격이 주소에 실렸다");
    const headers = call.init.headers as Record<string, string>;
    assert.equal(headers.authorization, `Bearer ${TOKEN}`);
    assert.equal(call.init.method, "GET", "읽기 전용 통로인데 다른 방법으로 두드린다");
    assert.equal(call.init.cache, "no-store", "답을 담아 두면 저쪽에서 방금 고친 일정이 안 보인다");
    assert.ok(call.init.signal instanceof AbortSignal, "기다릴 시간 상한이 없다 — 달력이 함께 멈춘다");
  });

  /* ---------------------------------------------------------------- */
  /* ⑦ 받은 줄을 다시 검사한다                                          */
  /* ---------------------------------------------------------------- */

  check("⑦ 칸 열여섯 — 저쪽 tools/trips-api.js 의 TRIP_FEED_FIELDS 와 같은 목록이다", () => {
    assert.equal(TRIP_FEED_FIELDS.length, 16);
    assert.deepEqual(
      [...TRIP_FEED_FIELDS].sort(),
      ["customer", "date", "deliverer", "endDate", "id", "length", "lot", "memo", "place", "product", "purpose", "qty", "serial", "site", "spec", "type"],
    );
    assert.deepEqual(Object.keys(trip(RF_ROW)).sort(), [...TRIP_FEED_FIELDS].sort());
  });

  check("⑦ 🔴 달력에 놓을 수 없는 줄은 **그 줄만** 버린다", () => {
    const rows = readTripsPayload({
      trips: [RF_ROW, { ...RF_ROW, id: "bad-1", date: "" }, { ...RF_ROW, id: "bad-2", date: "2026-13-40" }, null, "줄 아님", OVERSEAS_ROW],
    });
    assert.ok(rows, "모양은 맞는 답인데 통째로 버렸다");
    assert.deepEqual(rows.map((r) => r.id), ["t-rf-1", "t-ovs-1"]);
  });

  check("⑦ 🔴 말이 안 되는 endDate 는 하루짜리로 본다 — 안 막으면 달력 **모든 칸**에 그 줄이 선다", () => {
    for (const bad of ["2026-12-02", "그저께", "9999-99-99"]) {
      const row = trip({ ...RF_ROW, endDate: bad });
      assert.equal(row.endDate, "", `${bad} 가 기간으로 살아남았다`);
    }
    // 바른 값은 그대로 산다
    assert.equal(trip({ ...RF_ROW, endDate: "2026-12-05" }).endDate, "2026-12-05");
  });

  check("⑦ 글자가 아닌 값·앞뒤 공백은 눕힌다 — 화면에 undefined 가 찍히지 않는다", () => {
    const row = trip({ ...RF_ROW, memo: "  교체  ", qty: 3 as unknown as string, site: null as unknown as string });
    assert.equal(row.memo, "교체");
    assert.equal(row.qty, "");
    assert.equal(row.site, "");
    // 🔵 수량·길이는 글자다(「5m」을 숫자로 읽으려 들면 그 줄이 조용히 빈다)
    assert.equal(trip({ ...RF_ROW, length: "5m", qty: "2" }).length, "5m");
  });

  /* ---------------------------------------------------------------- */
  /* ⑧ 경계 — 판단은 망도 DB 도 모른다                                  */
  /* ---------------------------------------------------------------- */

  check("⑧ 🔴 feed.ts 는 망도 DB 도 모른다 — 그래야 이 검사가 서버 없이 돈다", () => {
    const code = codeOnly(feedSource);
    for (const bad of ["fetch(", "process.env", "@/lib/db", "drizzle"]) {
      assert.ok(!code.includes(bad), `판단 쪽에 ${bad} 가 들어왔다`);
    }
    // 망을 타는 자리는 한 곳뿐이다
    const client = codeOnly(read("src/lib/trips/client.ts"));
    assert.equal(client.split("fetch(").length - 1, 1, "망을 타는 자리가 둘이 됐다");
  });

  check("⑧ 첫 화면은 서버 컴포넌트 그대로다 — 경계가 깨지면 build 에서만 드러난다", () => {
    for (const bad of ['"use client"', "'use client'", "useState", "useEffect", "onClick"]) {
      assert.ok(!page.includes(bad), `첫 화면에 ${bad} 가 생겼다`);
    }
  });

  /* ---------------------------------------------------------------- */
  /* ⑨ 🔴 연이어 며칠이면 한 덩어리 (2026-12-02 요청)                   */
  /* ---------------------------------------------------------------- */

  check("⑨ 🔴 (가) 기간 건이 **한 막대**다 — 날마다 따로 서지 않는다", () => {
    const rows = [trip({ ...OVERSEAS_ROW, date: "2026-12-07", endDate: "2026-12-10" })]; // 월~목, 한 주 안
    const runs = tripRuns(rows, CAL_FROM, CAL_TO);
    assert.equal(runs.length, 1, `덩어리가 ${runs.length}개다`);
    const bar = barOn(rows, "2026-12-08");
    assert.equal(bar.span, 4, "막대가 네 칸을 덮지 않는다");
    assert.deepEqual(bar.days, ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]);
    assert.ok(bar.isStart && bar.isEnd, "한 주 안에서 끝나는데 이어지는 모양이다");
    // 🔴 덮는 네 날 어디서 봐도 **같은 막대 하나**다(조각이 넷이 아니다)
    for (const d of bar.days) assert.equal(barOn(rows, d).key, bar.key, `${d} 에 다른 막대가 섰다`);
    assert.equal(bar.startIndex, 1, "시작 칸(월요일)이 틀렸다");
  });

  check("⑨ 🔴 주 경계에서 **막대가 갈리고, 새 막대도 글자를 적는다**", () => {
    const rows = [trip(OVERSEAS_ROW)]; // 12/05(토) ~ 12/08(화) — 주를 넘는다
    const first = barOn(rows, "2026-12-05");
    const second = barOn(rows, "2026-12-07");
    assert.notEqual(first.key, second.key, "주를 넘는데 막대가 하나다 — 그릴 수가 없다");
    assert.equal(first.span, 1);
    assert.equal(first.startIndex, 6, "토요일 칸이 아니다");
    assert.equal(second.span, 3);
    assert.equal(second.startIndex, 0, "다음 주 첫 칸(일요일)에서 시작하지 않는다");
    // 🔵 글자는 **막대마다** 적힌다 — 주가 바뀐 줄에 글자 없는 막대만 남지 않는다
    assert.equal(first.text, "다라상사 본사 · 김철수");
    assert.equal(second.text, "다라상사 본사 · 김철수");
    // 🔴 이어지는 쪽 모서리는 안 둥글린다
    assert.equal(tripBarClass(first), `${TRIP_OVERSEAS_CHIP} rounded-l`);
    assert.equal(tripBarClass(second), `${TRIP_OVERSEAS_CHIP} rounded-r`);
  });

  check("⑨ 🔴 (나) **하루짜리가 연달아도** 한 막대 — RF·MB·CABLE 은 날마다 줄이 따로 온다", () => {
    const rows = ["2026-12-01", "2026-12-02", "2026-12-03"].map((date, i) =>
      trip({ ...RF_ROW, id: `r${i}`, date, serial: `SN-00${i}`, product: i === 2 ? "RFK200FH" : RF_ROW.product }),
    );
    assert.equal(tripRuns(rows, CAL_FROM, CAL_TO).length, 1, "날짜마다 따로 서면 쓰는 분 눈에는 세 건이다");
    const bar = barOn(rows, "2026-12-02");
    assert.equal(bar.span, 3);
    assert.ok(bar.isStart && bar.isEnd);
    assert.equal(bar.startIndex, 2, "11-29(일) 기준 세 번째 칸이어야 한다");
    for (const d of bar.days) assert.equal(barOn(rows, d).key, bar.key);
    // 🔵 제품·S/N 이 달라도 묶인다 — 한 줄이 제품 한 대라 같은 납품에서도 줄마다 다르다
  });

  check("⑨ 🔴 **하루라도 비면 막대가 둘** — 이어 붙이면 안 간 날에도 있었던 것이 된다", () => {
    const rows = [
      trip({ ...RF_ROW, id: "a", date: "2026-12-01" }),
      trip({ ...RF_ROW, id: "b", date: "2026-12-03" }),
    ];
    assert.equal(tripRuns(rows, CAL_FROM, CAL_TO).length, 2);
    assert.equal(barsOn(rows, "2026-12-02").length, 0, "안 간 날을 막대가 덮었다");
    for (const d of ["2026-12-01", "2026-12-03"]) {
      const bar = barOn(rows, d);
      assert.equal(bar.span, 1, `${d} 막대가 하루짜리가 아니다`);
      assert.ok(bar.isStart && bar.isEnd);
      assert.ok(tripBarClass(bar).includes("rounded"), "하루짜리인데 모서리가 이어진 모양이다");
      assert.equal(tripBarStyle(bar, 1).width, "100%", "하루짜리가 옆 칸까지 뻗는다");
    }
  });

  check("⑨ 🔴 **다른 건은 안 묶인다** — 구분·거래처·납품자 중 하나만 달라도 둘이다", () => {
    const base = { ...RF_ROW, date: "2026-12-01" };
    for (const [무엇, 바꾼것] of [
      ["납품자", { deliverer: "김철수" }],
      ["거래처", { customer: "다라상사" }],
      ["구분", { type: "CABLE" }],
    ] as const) {
      const rows = [trip({ ...base, id: "a" }), trip({ ...base, ...바꾼것, id: "b", date: "2026-12-02" })];
      assert.equal(tripRuns(rows, CAL_FROM, CAL_TO).length, 2, `${무엇} 가 달라도 한 덩어리로 묶였다`);
      for (const d of ["2026-12-01", "2026-12-02"]) {
        const bar = barOn(rows, d);
        assert.equal(bar.span, 1, `${무엇}: ${d} 가 하루짜리로 안 보인다`);
      }
    }
    // 🔵 열쇠에 제품 칸은 **안 들어간다**(들어가면 같은 납품이 대수만큼 쪼개진다)
    assert.equal(
      tripRunKey(trip({ ...base, serial: "SN-1" })),
      tripRunKey(trip({ ...base, serial: "SN-2", product: "다른제품", site: "2공장" })),
    );
    assert.notEqual(tripRunKey(trip(base)), tripRunKey(trip({ ...base, deliverer: "김철수" })));
    // 🔴 이어 붙이는 글자가 사람이 적는 값에 들어갈 수 있으면 다른 건이 같은 열쇠가 된다
    assert.notEqual(
      tripRunKey(trip({ ...base, customer: "가나 다라", deliverer: "홍길동" })),
      tripRunKey(trip({ ...base, customer: "가나", deliverer: "다라 홍길동" })),
    );
  });

  check("⑨ 🔴 글자가 같아도 **기간이 다르면 안 합친다** — 길이가 다른 막대다", () => {
    const rows = [
      trip({ ...RF_ROW, id: "a", date: "2026-12-01" }),
      trip({ ...RF_ROW, id: "b", date: "2026-12-02" }), // RF 는 12/1~12/2
      trip({ ...RF_ROW, id: "c", type: "CABLE", date: "2026-12-02", spec: "RG-214" }), // Cable 은 12/2 하루
    ];
    const bars = barsOn(rows, "2026-12-02");
    assert.equal(bars.length, 2, "기간이 다른 둘이 한 막대로 합쳐졌다");
    assert.deepEqual(bars.map((b) => b.span), [2, 1], "먼저 시작한 막대가 위에 서지 않는다");
    assert.deepEqual(bars.map((b) => b.lane), [0, 1], "겹치는데 같은 줄에 섰다");
  });

  check("⑨ 🔴 레인은 **겹칠 때만** 내려간다 — 안 겹치면 같은 줄을 다시 쓴다", () => {
    const rows = [
      trip({ ...RF_ROW, id: "a", date: "2026-12-01" }),
      trip({ ...RF_ROW, id: "b", date: "2026-12-02" }), // 가나전자 12/1~12/2 (lane 0)
      trip({ ...RF_ROW, id: "c", customer: "다라상사", date: "2026-12-02" }), // 겹친다 → lane 1
      trip({ ...RF_ROW, id: "d", customer: "마바전기", date: "2026-12-04" }), // 안 겹친다 → lane 0
    ];
    const week = weekOf(rows, "2026-12-01");
    assert.equal(week?.bars.length, 3);
    assert.equal(week?.lanes, 2, "비워 두는 줄 수가 틀렸다");
    const laneOf = (customer: string) => week?.bars.find((b) => b.text.startsWith(customer))?.lane;
    assert.equal(laneOf("가나전자"), 0);
    assert.equal(laneOf("다라상사"), 1, "겹치는 막대가 같은 줄에 섰다 — 하나가 가려진다");
    assert.equal(laneOf("마바전기"), 0, "안 겹치는데 줄을 새로 팠다 — 칸이 쓸데없이 낮아진다");
  });

  check("⑨ 🔴 화면 밖으로 이어지면 그쪽 모서리를 안 둥글린다", () => {
    const rows = [trip(OVERSEAS_ROW)]; // 12/05 ~ 12/08
    // 둘째 주만 그린다 = 막대가 화면 밖(앞)에서 이어져 들어온다
    const week = tripWeeksOf(rows, [WEEKS[1]]).get(WEEKS[1][0]);
    const bar = (week?.bars ?? [])[0];
    assert.ok(bar, "잘린 범위에서 막대가 사라졌다");
    assert.equal(bar.isStart, false, "밖에서 이어져 오는데 시작처럼 그린다");
    assert.equal(bar.isEnd, true);
    assert.equal(tripBarClass(bar), `${TRIP_OVERSEAS_CHIP} rounded-r`);
  });

  check("⑨ 모서리 네 가지", () => {
    const bar = (isStart: boolean, isEnd: boolean) => tripBarClass({ isOverseas: false, isStart, isEnd });
    assert.equal(bar(true, true), `${TRIP_CHIP} rounded`);
    assert.equal(bar(true, false), `${TRIP_CHIP} rounded-l`);
    assert.equal(bar(false, true), `${TRIP_CHIP} rounded-r`);
    assert.equal(bar(false, false), TRIP_CHIP);
  });

  check("⑨ 🔴 막대가 **칸 경계를 넘는다** — 겹친 테두리 한 줄씩을 되더한다", () => {
    assert.deepEqual(tripBarStyle({ span: 1, lane: 0 }, 1), {
      right: "0",
      width: "100%",
      bottom: `${TRIP_BAR_INSET}px`,
      height: `${TRIP_BAR_HEIGHT}px`,
    });
    assert.equal(tripBarStyle({ span: 3, lane: 0 }, 1).width, "calc(3 * 100% + 2px)");
    assert.equal(tripBarStyle({ span: 7, lane: 0 }, 1).width, "calc(7 * 100% + 6px)");
    // 🔴 레인 0 이 맨 위 — 아래에서부터 쌓는다
    assert.equal(tripBarStyle({ span: 1, lane: 0 }, 3).bottom, `${TRIP_BAR_INSET + 2 * TRIP_BAR_LANE}px`);
    assert.equal(tripBarStyle({ span: 1, lane: 2 }, 3).bottom, `${TRIP_BAR_INSET}px`);
  });

  check("⑨ 🔴 **휴가 딱지는 막대에 안 깔린다** — 그 주 모든 칸이 같은 높이를 비운다", () => {
    assert.equal(tripLaneReserveStyle(undefined), undefined, "막대가 없는 주인데 자리를 비운다");
    assert.equal(tripLaneReserveStyle({ bars: [], lanes: 0 }), undefined);
    for (const lanes of [1, 2, 3]) {
      const reserve = tripLaneReserveStyle({ bars: [], lanes });
      assert.equal(reserve?.paddingBottom, `${TRIP_BAR_INSET + lanes * TRIP_BAR_LANE}px`);
      // 🔴 비운 높이가 **맨 위 막대까지** 덮어야 한다
      const top = TRIP_BAR_INSET + (lanes - 1) * TRIP_BAR_LANE + TRIP_BAR_HEIGHT;
      assert.ok(
        Number.parseInt(reserve?.paddingBottom ?? "0", 10) >= top,
        `레인 ${lanes}: 비운 높이(${reserve?.paddingBottom})가 막대 꼭대기(${top}px)보다 낮다 — 휴가 딱지가 깔린다`,
      );
    }
  });

  /* ---------------------------------------------------------------- */
  /* ⑪ 🔴 그리는 차례 — 막대를 덮어 버리던 자리 (2026-12-02 실제 결함)  */
  /* ---------------------------------------------------------------- */

  /*
   * 🔴 이 묶음이 왜 뒤늦게 생겼나: 앞선 검사 50개가 전부 **자료**(어느 막대가
   * 어느 날을 덮는가)와 **글자**(클래스 이름)만 쟀다. 결함은 둘 다 멀쩡한데
   * **그려지는 차례**에서 났다 — 선택한 칸의 배경이 앞 칸에서 뻗어 나온 막대를
   * 덮었다. 브라우저 없이 픽셀을 잴 수는 없으므로, 그 규칙을 **구조로** 못 박는다:
   * 「막대는 자기가 덮는 칸 가운데 **가장 나중에 그려지는 칸**에 매단다」.
   */

  check("⑪ 🔴 **어느 날을 선택해도 막대가 그대로 선다** — 선택한 칸 배경이 덮던 자리", () => {
    // 1) 칸(td)이 쓰는 배경을 **소스에서 센다** — 늘어나면 이 판단을 다시 해야 한다
    const tdOpen = page.slice(page.indexOf("relative h-28"), page.indexOf("}`}", page.indexOf("relative h-28")));
    const 배경 = [...tdOpen.matchAll(/bg-[a-z]+-\d+(?:\/\d+)?/g)].map((m) => m[0]).sort();
    assert.deepEqual(
      배경,
      ["bg-red-50/60", "bg-sky-50", "bg-slate-50/70"],
      "칸 배경이 늘거나 줄었다 — 막대를 덮는 자리가 달라졌으니 아래 판단을 다시 재라",
    );
    // 🔵 셋 중 **선택(bg-sky-50)만 불투명**이라 막대가 아예 사라졌고, 나머지 둘은
    //    반투명이라 연해 보였다. 증상 셋이 배경 셋과 그대로 맞물린다.
    assert.ok(!배경[1].includes("/"), "선택 배경이 반투명이 됐다 — 증상 설명이 달라진다");

    // 2) 🔴 그래서 막대는 **마지막으로 덮는 칸**에 매단다
    assert.ok(
      page.includes("visibleTripBars(tripWeek).filter((b) => b.endIndex === dayIndex)"),
      "막대를 **시작 칸**에 매달면 선택한 날·주말·달 밖 칸이 그 위를 덮는다",
    );
    const style = tripBarStyle({ span: 3, lane: 0 }, 1);
    assert.equal(style.right, "0", "오른쪽에 매달지 않으면 왼쪽으로 뻗을 수 없다");
    assert.ok(!("left" in style), "left 를 함께 주면 width 가 무시되고 칸 하나에 갇힌다");

    // 3) 🔴 선택 상태는 막대 계산에 **아예 안 들어간다**
    const barsBlock = page.slice(page.indexOf("{bars.map("), page.indexOf("</td>"));
    assert.ok(barsBlock.includes("tripBarStyle(bar, lanes)"), "막대 묶음을 못 찾았다");
    for (const bad of ["selected", "isSelected"]) {
      assert.ok(!barsBlock.includes(bad), `막대가 ${bad} 를 본다 — 선택에 따라 달라지면 안 된다`);
    }
    assert.ok(!page.includes("tripWeeksOf(tripFeed.trips, weeks, selected"), "막대 셈에 선택이 들어갔다");
  });

  check("⑪ 🔴 덮는 칸은 **모두 매단 칸보다 앞서** 그려진다 — 주 어디서 시작하든", () => {
    // 한 주를 가로지르는 막대(일~토)와 가운데 하루짜리를 함께 세워 본다
    const rows = [
      trip({ ...OVERSEAS_ROW, id: "ovs", date: "2026-12-06", endDate: "2026-12-12" }),
      trip({ ...RF_ROW, id: "rf", date: "2026-12-09" }),
    ];
    const week = weekOf(rows, "2026-12-09");
    assert.equal(week?.bars.length, 2, "잴 막대가 모자란다");
    for (const bar of week?.bars ?? []) {
      const indices = bar.days.map((d) => WEEKS[1].indexOf(d));
      assert.ok(indices.length > 0, "덮는 칸이 없다 — 아래 단언이 공짜로 통과한다");
      assert.equal(bar.endIndex, Math.max(...indices), "매단 칸이 마지막 칸이 아니다");
      assert.equal(bar.startIndex, Math.min(...indices));
      assert.equal(bar.endIndex - bar.startIndex + 1, bar.span);
      // 🔴 덮는 칸이 전부 매단 칸보다 **앞**이어야 그 배경이 막대를 못 덮는다
      for (const i of indices) {
        assert.ok(i <= bar.endIndex, `칸 ${i} 가 매단 칸(${bar.endIndex})보다 뒤에 있다`);
      }
    }
  });

  check("⑪ 🔴 막대 색은 **불투명**이다 — 반투명이면 칸 배경이 비쳐 요일마다 달라 보인다", () => {
    for (const [이름, color] of [
      ["납품 출장", TRIP_CHIP],
      ["기타 출장", TRIP_OVERSEAS_CHIP],
    ] as const) {
      for (const token of color.split(/\s+/)) {
        assert.ok(!token.includes("/"), `${이름}: ${token} 에 투명도가 붙었다 — 주말 칸에서 연해 보인다`);
      }
    }
    // 🔵 막대 자체에도 투명도·혼합이 붙으면 안 된다
    const i = page.indexOf("${tripBarClass(bar)}`}");
    const 막대클래스 = page.slice(page.lastIndexOf("className=", i), i);
    for (const bad of ["opacity-", "mix-blend", "bg-opacity"]) {
      assert.ok(!막대클래스.includes(bad), `막대에 ${bad} 가 붙었다 — 칸 배경이 비친다`);
    }
  });

  check("⑪ 🔴 막대에 **z 를 걸지 않는다** — 걸면 머리말(sticky z-30)과 다툰다", () => {
    const header = read("src/components/AppHeader.tsx");
    assert.ok(header.includes("sticky top-0 z-30"), "머리말의 쌓임 값이 바뀌었다 — 아래 판단을 다시 재라");
    const i = page.indexOf("${tripBarClass(bar)}`}");
    const 막대클래스 = page.slice(page.lastIndexOf("className=", i), i);
    assert.ok(
      !/\bz-(?:\d|\[)/.test(막대클래스),
      "막대에 z 가 붙었다 — 30 이상이면 스크롤할 때 머리말 위로 떠오르고, 그 결함은 스크롤해야만 보인다",
    );
    // 🔴 z 없이도 가려지지 않는 까닭이 바로 위 ⑪ 들이다(매단 칸이 마지막이라 나중에 그려진다)
    assert.ok(page.includes("b.endIndex === dayIndex"), "z 도 없고 매단 칸도 마지막이 아니면 막대가 덮인다");
  });

  check("⑨ 화면이 막대를 그린다 — 칸 밖에 · 누르는 것은 **그 날 칸**", () => {
    assert.ok(page.includes("tripWeeksOf(tripFeed.trips, weeks)"), "칸이 막대를 안 읽는다");
    assert.ok(page.includes("style={tripBarStyle(bar, lanes)}"), "자리·크기 셈을 화면이 안 쓴다");
    assert.ok(page.includes("${tripBarClass(bar)}"), "모서리·색을 화면이 안 쓴다");
    assert.ok(page.includes("style={laneReserve}"), "칸이 막대 자리를 안 비운다 — 휴가 딱지가 깔린다");
    assert.ok(
      page.includes("visibleTripBars(tripWeek).filter((b) => b.endIndex === dayIndex)"),
      "막대를 매단 칸(마지막으로 덮는 칸)에서만 그리지 않는다 — ⑪ 참조",
    );
    // 🔴 막대는 **Link 밖**에 있어야 칸 경계를 넘는다 — 안에 넣으면 칸 여백에 매인다
    assert.ok(page.indexOf("</Link>") < page.indexOf("{bars.map("), "막대가 Link 안으로 들어갔다");
    assert.ok(/<td[\s\S]{0,200}relative h-28/.test(page), "칸(td)이 막대의 기준이 아니다");
    // 오른쪽 기둥은 줄 단위 그대로
    assert.ok(page.includes("tripsByDay(tripFeed.trips, from, to)"), "오른쪽 기둥이 줄 단위를 잃었다");
    assert.ok(page.includes("tripDetailLines(t).map("), "오른쪽 기둥이 줄마다 자세히를 잃었다");
  });

  /* ---------------------------------------------------------------- */
  /* ⑩ 🔴 기타 출장만 다른 색 · 진한 바탕 + 흰 글자                     */
  /* ---------------------------------------------------------------- */

  check("⑩ 🔴 기타 출장만 다른 색 — 나머지 셋은 같은 색", () => {
    assert.equal(tripColor("OVERSEAS"), TRIP_OVERSEAS_CHIP);
    for (const type of ["RF", "MB", "CABLE", "SOMETHING_NEW"]) {
      assert.equal(tripColor(type), TRIP_CHIP, `${type} 의 색이 바뀌었다`);
    }
    assert.equal(tripBarClass({ isOverseas: true, isStart: true, isEnd: true }), `${TRIP_OVERSEAS_CHIP} rounded`);
    assert.equal(barOn([trip(OVERSEAS_ROW)], "2026-12-05").isOverseas, true);
    assert.equal(barOn([trip(RF_ROW)], "2026-12-03").isOverseas, false);
  });

  check("⑩ 🔴 **진한 바탕에 흰 글자**다 — 연한 색은 쓰는 분이 「너무 밝다」고 하셨다", () => {
    for (const [이름, color] of [
      ["납품 출장", TRIP_CHIP],
      ["기타 출장", TRIP_OVERSEAS_CHIP],
    ] as const) {
      assert.ok(color.includes("text-white"), `${이름}: 글자가 흰색이 아니다(${color})`);
      const bg = /\bbg-[a-z]+-(\d+)\b/.exec(color);
      assert.ok(bg, `${이름}: 바탕색을 못 읽었다(${color})`);
      assert.ok(
        Number(bg[1]) >= 600,
        `${이름}: 바탕이 ${bg[1]} 이라 흰 글자가 안 읽힌다 — 진한 쪽(600 이상)으로 간다`,
      );
    }
  });

  check("⑩ 🔴 두 출장 색이 서로도, 휴가 갈래의 색과도 한 낱말도 안 겹친다", () => {
    const labels = read("src/lib/leave/labels.ts");
    const a = TRIP_CHIP.split(/\s+/);
    const b = TRIP_OVERSEAS_CHIP.split(/\s+/);
    assert.ok(a.length >= 3 && b.length >= 3, "색 지정이 비었다 — 아래 단언이 공짜로 통과한다");
    for (const token of [...a, ...b]) {
      // 🔵 흰 글자는 둘이 함께 쓴다(바탕이 다르므로 섞이지 않는다)
      if (token === "text-white") continue;
      assert.ok(!labels.includes(token), `휴가 갈래가 이미 쓰는 색이다: ${token}`);
      if (a.includes(token)) assert.ok(!b.includes(token), `두 출장 색이 겹친다: ${token}`);
    }
    // 🔴 같은 계열의 진하기 차이는 「다른 색」이 아니다 — 11px 막대에서 안 갈린다
    const family = (c: string) =>
      c
        .split(/\s+/)
        .filter((t) => t !== "text-white")
        .map((t) => t.replace(/^(?:bg|text|border)-/, "").replace(/-\d+$/, ""));
    assert.equal(
      new Set([...family(TRIP_CHIP), ...family(TRIP_OVERSEAS_CHIP)]).size,
      2,
      "두 출장 색이 같은 계열이다",
    );
  });

  check("⑩ 🔴 색이 둘이면 **범례도 둘**이다", () => {
    assert.ok(page.includes("}>납품 출장(RF 이슈관리)</span>"), "납품 출장 범례가 없다");
    assert.ok(page.includes("}>기타 출장</span>"), "기타 출장 범례가 없다");
    assert.ok(page.includes("${TRIP_OVERSEAS_CHIP}`}>기타 출장"), "범례의 기타 출장이 그 색을 안 쓴다");
    assert.ok(page.includes("${TRIP_CHIP}`}>납품 출장"), "범례의 납품 출장이 그 색을 안 쓴다");
  });

  console.log(`\n${passed}개 통과`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
