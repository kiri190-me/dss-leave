/**
 * ============================================================================
 * RF 이슈관리(dss-trouble)의 출장 일정 — 달력에 그릴 모양으로 (2026-12-02)
 * ============================================================================
 * 내주는 쪽은 읽기 전용 통로 하나다:
 *
 *   GET /api/integration/trips?from=YYYY-MM-DD&to=YYYY-MM-DD
 *   Authorization: Bearer <TRIPS_API_TOKEN>
 *   → 200 { "trips": [ { 칸 열여섯 }, … ] }
 *
 * 이 파일은 그 답을 **판단**한다 — 망도 DB 도 모른다. 그래서 서버 없이 그대로
 * 시험할 수 있고(`npm run test:trips`), 망을 타는 자리는 `client.ts` 한 곳뿐이다.
 * leave/portal-notifications.ts 가 「포털이 물어 올 때의 판단」을 라우트에서 떼어
 * 둔 것과 같은 자리이고 까닭도 같다.
 *
 * ── 🔴 빈 칸은 **빈 글자**로 온다 ─────────────────────────────────────────
 * 내주는 쪽이 칸 열여섯을 언제나 다 채워 보낸다 — 값이 없으면 `''` 다(저쪽
 * tools/trips-api.js 의 feedRow: 「없는 칸을 빼서 보내면 받는 쪽이 『키가 없다』와
 * 『빈 글자다』 두 꼴을 다 다뤄야 한다」). 그래서 이 파일도 **빈 글자 하나로만**
 * 센다. `null` 이나 키 없음은 오지 않지만, 그래도 아래 `textOf` 가 한 꼴로
 * 눕힌다 — 저쪽이 언젠가 바뀌어도 화면에 `undefined` 가 찍히지는 않게.
 *
 * ── 🔴 받은 줄을 **다시 검사한다** ────────────────────────────────────────
 * 남의 시스템이 만든 글자다. 줄 하나가 이상하다고 달력이 통째로 깨지면 안 되므로
 * **그 줄만** 버린다(auth/oidc.ts 의 `toBellItem` 과 같은 처신). 버리는 기준은
 * 하나뿐이다 — **달력에 놓을 수 없는 줄**(날짜가 날짜가 아닌 줄).
 *
 * ── 🔴 이름이 갈리는 칸이 셋 ──────────────────────────────────────────────
 * 저쪽은 **같은 칸을 구분에 따라 다른 이름으로** 쓴다(public/app.js:1865-1868 의
 * 주석 그대로: 「기타 출장은 같은 칸을 다른 이름으로 쓴다 (날짜=출발일,
 * 거래처=방문처, 납품자=출장자)」). 가르는 것은 `type === 'OVERSEAS'` **하나뿐**
 * 이다. 🔴 `customer` 를 「거래처」로만 적어 두면 기타 출장 줄에서 **방문처가
 * 거래처로 보이는** 거짓말이 된다 — 오류가 아니라 그냥 틀린 글자라 아무도
 * 신고하지 않는다.
 * ============================================================================
 */

import { addDays, eachDay, isYmd } from "@/lib/dates";

/* ------------------------------------------------------------------ */
/* 줄의 모양                                                            */
/* ------------------------------------------------------------------ */

/**
 * 저쪽이 쓰는 구분 넷. 🔵 RF·MB·CABLE 은 **하루짜리 납품**이고, OVERSEAS(기타
 * 출장)만 `endDate` 로 여러 날에 걸친다.
 */
export const TRIP_TYPES = ["RF", "MB", "CABLE", "OVERSEAS"] as const;
export type TripType = (typeof TRIP_TYPES)[number];

/**
 * 한 줄.
 *
 * 🔴 **값은 전부 글자다.** `qty`·`length` 도 숫자가 아니라 글자로 온다(저쪽
 * 화면이 「5m」·「2」를 사람이 적는 칸 그대로 나른다). 숫자로 바꾸지 않는다 —
 * 「5m」를 숫자로 읽으려는 순간 그 줄이 조용히 빈 칸이 된다.
 *
 * 🔴 `type` 을 `TripType` 으로 좁히지 **않는다.** 저쪽이 구분을 하나 더 늘리는
 * 날, 모르는 값이라고 줄을 버리면 달력에서 **아무 일도 안 일어난 것처럼** 사라진다.
 * 우리가 실제로 가르는 것은 `OVERSEAS` 인가 하나뿐이므로(위 머리말), 모르는
 * 구분은 「기타 아닌 것」으로 그대로 그리고 이름만 `출장` 으로 물러선다.
 */
export type TripRow = {
  id: string;
  type: string;
  /** 🔴 필수. `YYYY-MM-DD`(시각 없음). 기타 출장에서는 **출발일**이다. */
  date: string;
  /** 🔴 OVERSEAS 일 때만 채워진다. 하루짜리는 빈 글자. */
  endDate: string;
  /** 🔴 OVERSEAS 면 **방문처**다. 저쪽에서 필수 칸이라 비는 일이 없다. */
  customer: string;
  site: string;
  product: string;
  /** L/N */
  lot: string;
  /** S/N */
  serial: string;
  /** 품명 / 규격 (CABLE) */
  spec: string;
  length: string;
  qty: string;
  /** 🔴 OVERSEAS 면 **출장자**다. */
  deliverer: string;
  memo: string;
  place: string;
  purpose: string;
};

/**
 * 🔴 **내주는 줄의 칸 — 열여섯.** 저쪽 tools/trips-api.js 의 `TRIP_FEED_FIELDS`
 * 와 같은 목록이다(사람이 적는 칸 열다섯 + `id`).
 *
 * 🔴 `keyof TripRow` 로 못 박아 둔 까닭: 이름을 하나 잘못 적으면 그 칸만 영영
 * 빈 글자가 되는데, 화면에서는 「그 줄에 그 값이 없었나 보다」로 보여 아무도 못
 * 찾는다. 이름이 어긋나면 **여기서 컴파일이 멈춘다.**
 */
export const TRIP_FEED_FIELDS: readonly (keyof TripRow)[] = [
  "id",
  "type",
  "date",
  "customer",
  "site",
  "product",
  "lot",
  "serial",
  "spec",
  "length",
  "qty",
  "deliverer",
  "memo",
  "endDate",
  "place",
  "purpose",
];

/* ------------------------------------------------------------------ */
/* 받은 것을 줄로                                                       */
/* ------------------------------------------------------------------ */

/** 글자가 아니면 빈 글자로. 🔵 앞뒤 공백은 떼어 낸다 — 「있는가」의 답이 흔들린다. */
function textOf(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * 한 줄을 눕힌다. 달력에 놓을 수 없으면 `null`(그 줄만 버린다).
 *
 * 🔴 `endDate` 가 날짜가 아니거나 `date` 보다 **이르면 없는 것으로 본다.** 안
 * 막으면 `'9999-12-31'` 같은 값 하나가 달력 **모든 칸**에 그 줄을 그린다 —
 * 오류도 빈 화면도 아니라서 한참 뒤에야 눈으로 발견된다.
 */
export function normalizeTripRow(row: unknown): TripRow | null {
  if (typeof row !== "object" || row === null) return null;
  const raw = row as Record<string, unknown>;

  const date = textOf(raw.date);
  if (!isYmd(date)) return null;

  const end = textOf(raw.endDate);
  const endDate = isYmd(end) && end >= date ? end : "";

  const out: Record<string, string> = {};
  for (const field of TRIP_FEED_FIELDS) out[field] = textOf(raw[field]);
  out.date = date;
  out.endDate = endDate;
  return out as unknown as TripRow;
}

/**
 * 답 본문 전체를 줄 목록으로. 🔴 **모양이 아니면 `null`** 이다.
 *
 * 빈 배열과 `null` 을 가르는 까닭: 「오늘 출장이 없다」와 「저쪽이 우리가 모르는
 * 답을 줬다」는 **다른 말**이다. 둘을 같은 빈 목록으로 뭉개면 화면이 「없음」을
 * 보여 주고 사람은 그것을 믿는다. 줄 하나가 이상한 것(그 줄만 버린다)과 답
 * 자체가 이상한 것(통째로 못 믿는다)도 같은 이유로 갈린다.
 */
export function readTripsPayload(body: unknown): TripRow[] | null {
  if (typeof body !== "object" || body === null) return null;
  const list = (body as Record<string, unknown>).trips;
  if (!Array.isArray(list)) return null;

  const out: TripRow[] = [];
  for (const row of list) {
    const trip = normalizeTripRow(row);
    if (trip) out.push(trip);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 가져왔는가                                                           */
/* ------------------------------------------------------------------ */

/**
 * 🔴 **셋을 가른다.** 「없다」와 「못 물어봤다」가 화면에서 같아 보이면 사람은
 * 없는 줄 안다(auth/oidc.ts 의 `degraded` 칸이 적어 둔 것과 같은 걱정인데,
 * 이쪽은 **화면에 보여 준다** — 종은 비어 있어도 그만이지만 달력의 「출장
 * 없음」은 사람이 일정을 짜는 근거가 된다).
 *
 *   ok              물어서 받았다. 줄이 0개면 **정말 없는 것**이다.
 *   unreachable     물었는데 못 받았다(죽었든·거절했든·답이 이상하든).
 *   not-configured  물을 수 없다(주소나 자격이 안 적혀 있다).
 */
export type TripFeedStatus = "ok" | "unreachable" | "not-configured";

export type TripFeed = {
  status: TripFeedStatus;
  trips: TripRow[];
};

/** 🔴 「휴가·공휴일은 그대로」를 함께 적는다 — 달력 전체가 못 믿을 것이 되면 안 된다. */
export const TRIPS_UNREACHABLE_NOTICE =
  "RF 이슈관리에서 출장 일정을 가져오지 못했습니다. 출장이 없는 것이 아니라 못 물어본 것입니다 (휴가·공휴일은 그대로입니다).";

export const TRIPS_NOT_CONFIGURED_NOTICE =
  "출장 일정 통로가 설정되지 않아 출장은 보이지 않습니다 (휴가·공휴일은 그대로입니다).";

/** 화면 한 줄. 받아 왔으면 적을 말이 없다. */
export function tripFeedNotice(status: TripFeedStatus): string | null {
  if (status === "unreachable") return TRIPS_UNREACHABLE_NOTICE;
  if (status === "not-configured") return TRIPS_NOT_CONFIGURED_NOTICE;
  return null;
}

/* ------------------------------------------------------------------ */
/* 이름 — 🔴 OVERSEAS 인가로만 갈린다                                    */
/* ------------------------------------------------------------------ */

/** 🔴 가르는 자리는 **여기 하나**다. 화면에서 다시 비교하지 않는다. */
export function isOverseasTrip(type: string): boolean {
  return type === "OVERSEAS";
}

/** 저쪽 화면의 묶음 제목 그대로(public/app.js 의 TRIP_SEC). */
export const TRIP_TYPE_LABEL: Record<TripType, string> = {
  RF: "RF Generator",
  MB: "Matching Box",
  CABLE: "Cable",
  OVERSEAS: "기타 출장",
};

/** 모르는 구분은 「출장」으로 물러선다(위 TripRow.type 머리말). */
export function tripTypeLabel(type: string): string {
  return TRIP_TYPE_LABEL[type as TripType] ?? "출장";
}

/** `customer` 의 이름. 🔴 기타 출장에서는 거래처가 아니라 **방문처**다. */
export function customerLabel(type: string): string {
  return isOverseasTrip(type) ? "방문처" : "거래처";
}

/** `deliverer` 의 이름. 🔴 기타 출장에서는 납품자가 아니라 **출장자**다. */
export function delivererLabel(type: string): string {
  return isOverseasTrip(type) ? "출장자" : "납품자";
}

/** `date` 의 이름. 🔴 기타 출장에서는 날짜가 아니라 **출발일**이다. */
export function dateLabel(type: string): string {
  return isOverseasTrip(type) ? "출발일" : "날짜";
}

/**
 * 날짜 줄에 적을 이름. 여러 날에 걸쳐 있으면 **기간**이다 — 저쪽 화면의 기타
 * 출장 표도 그 칸의 머리글이 「기간」이다(app.js 의 TRIP_SEC). 「출발일 12월 1일
 * ~ 12월 5일」은 사람이 읽기에 어긋난 글자다.
 */
export function tripPeriodLabel(row: Pick<TripRow, "type" | "date" | "endDate">): string {
  return row.endDate && row.endDate !== row.date ? "기간" : dateLabel(row.type);
}

/* ------------------------------------------------------------------ */
/* 눌렀을 때 보일 줄                                                     */
/* ------------------------------------------------------------------ */

export type TripDetailLine = { label: string; value: string };

/**
 * 한 건에서 **값이 있는 칸만** 차례대로.
 *
 * 🔴 **빈 칸은 줄 자체가 없다.** 한 줄에 쓰이는 칸이 구분마다 다르다 — RF·MB 는
 * 제품명·L/N·S/N, CABLE 은 품명/규격·길이·수량, 기타 출장은 장소·목적이고,
 * 나머지는 빈 글자로 온다. 「제품명: 」처럼 이름만 남은 줄이 줄줄이 서면 **있는
 * 값이 묻힌다.**
 *
 * 🔴 **거래처와 방문처는 같은 칸이라 하나만 뜬다**(위 머리말). 둘을 다 적으면
 * 같은 값이 두 줄로 보인다.
 *
 * 🔵 차례는 쓰는 분이 정한 그대로다(2026-12-02): 제품명 · L/N · S/N · 거래처
 * (또는 방문처) · 사이트 · 품명/규격 · 길이 · 수량 · 장소 · 목적 · 비고.
 * 🔵 납품자(출장자)는 여기 없다 — 달력 딱지에 이미 적혀 있고, 눌렀을 때도 맨
 * 윗줄에 선다(화면 쪽).
 */
export function tripDetailLines(row: TripRow): TripDetailLine[] {
  const all: TripDetailLine[] = [
    { label: "제품명", value: row.product },
    { label: "L/N", value: row.lot },
    { label: "S/N", value: row.serial },
    { label: customerLabel(row.type), value: row.customer },
    { label: "사이트", value: row.site },
    { label: "품명 / 규격", value: row.spec },
    { label: "길이", value: row.length },
    { label: "수량", value: row.qty },
    { label: "장소", value: row.place },
    { label: "목적", value: row.purpose },
    { label: "비고", value: row.memo },
  ];
  return all.filter((line) => line.value !== "");
}

/* ------------------------------------------------------------------ */
/* 날짜별로 펼치기                                                      */
/* ------------------------------------------------------------------ */

/** 모르는 구분은 맨 뒤로. 같은 날 안에서 묶음 차례를 저쪽 화면과 맞춘다. */
function typeOrder(type: string): number {
  const i = TRIP_TYPES.indexOf(type as TripType);
  return i < 0 ? TRIP_TYPES.length : i;
}

/** 날짜 → 구분 → 거래처 → id. 그려지는 차례가 날마다 흔들리지 않게 한 곳에서 정한다. */
export function sortTrips(rows: readonly TripRow[]): TripRow[] {
  return [...rows].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      typeOrder(a.type) - typeOrder(b.type) ||
      a.customer.localeCompare(b.customer, "ko") ||
      a.id.localeCompare(b.id),
  );
}

/**
 * 날짜마다 어떤 출장이 있는가. 달력이 그리는 범위(`from`~`to`)로 잘라 준다.
 *
 * 🔴 **휴가와 다른 점이 하나 있다** — 휴가는 `workdaysBetween` 으로 펼쳐 주말과
 * 공휴일을 건너뛴다(그날은 휴가를 쓰지 않으니까). 출장은 **건너뛰지 않는다.**
 * 토요일에 출발하는 출장이 있고, 그 줄을 빼면 달력에서 그날이 비어 보인다.
 * 출장은 휴가 일수를 세지도 않으므로 빼야 할 까닭이 애초에 없다.
 *
 * 🔵 펼치는 틀 자체는 달력 화면이 휴가에 쓰는 것과 같다 — 범위 밖은 양쪽에서
 * 잘라 내고(`startDate < from ? from : …`), 날마다 그 날짜의 목록에 밀어 넣는다.
 */
export function tripsByDay(
  rows: readonly TripRow[],
  from: string,
  to: string,
): Map<string, TripRow[]> {
  const byDay = new Map<string, TripRow[]>();
  for (const row of sortTrips(rows)) {
    const start = row.date < from ? from : row.date;
    const last = row.endDate || row.date;
    const end = last > to ? to : last;
    // 범위와 아예 안 겹치는 줄(저쪽이 더 넓게 줬거나, 끝이 시작보다 이른 줄)
    if (start > end) continue;
    for (const day of eachDay(start, end)) {
      const list = byDay.get(day) ?? [];
      list.push(row);
      byDay.set(day, list);
    }
  }
  return byDay;
}

/* ------------------------------------------------------------------ */
/* 막대의 색 — 🔴 진한 바탕에 흰 글자 (2026-12-02 두 번째 요청)          */
/* ------------------------------------------------------------------ */

/**
 * 납품 출장(RF·MB·Cable) 막대의 색.
 *
 * 🔴 휴가 갈래가 쓰는 색을 하나도 쓰지 않는다 — 빨강(연차)·장미(반차)·호박
 * (여름휴가)·보라(경조사)·파랑(건강검진)·라임(예비군)·회색(기타)은 전부
 * labels.ts 의 `TYPE_CHIP` 이 이미 쓴다. 청록은 그 어느 것도 아니라서 **한 칸에
 * 섞여 서도 갈린다.** 색만으로는 모자랄까 봐 달력 위 범례에 이름을 함께
 * 세워 두었다(page.tsx 의 Legend).
 *
 * 🔴 **진한 바탕 + 흰 글자**다(쓰는 분이 보여 준 달력이 그 모양이고, 연한
 * 자홍을 「너무 밝다」고 하셨다). 🔵 **둘 다** 진하게 간다 — 한쪽만 진하면 같은
 * 자리에 선 두 막대가 「색이 다른 두 갈래」가 아니라 「하나는 켜지고 하나는 꺼진
 * 것」처럼 보인다. 700 짝인 까닭은 흰 글자의 대비다(600 은 11px 흰 글자에
 * 아슬아슬하다).
 *
 * 🔴 막대 **글자에는 「출장」을 안 붙인다.** 쓰는 분이 정한 글자가 「거래처 ·
 * 납품자」다(2026-12-02). 하루짜리 막대는 폰에서 칸 하나 폭뿐이라 앞에 두 글자를
 * 더하면 정작 거래처가 그만큼 잘린다.
 */
export const TRIP_CHIP = "bg-teal-700 text-white border-teal-800";

/**
 * 🔴 **기타 출장만 다른 색**(2026-12-02, 쓰는 분 요청 「[기타출장]은 다른 색으로」).
 *
 * 나머지 셋(RF·MB·CABLE)은 위 청록 그대로다 — 가르라고 하신 것은 기타 출장
 * 하나다. 가르는 것은 `type === 'OVERSEAS'` 하나뿐이고(이 파일 머리말), 그 판정은
 * `tripColor` 한 곳에서만 한다.
 *
 * 🔴 고른 까닭: 휴가 갈래가 쓰는 색과도, 위 청록과도 **한 낱말도 안 겹쳐야**
 * 한다(검사가 labels.ts 와 맞대 본다). 청록과 색상환에서 가장 먼 쪽이 자홍이고,
 * 진한 쪽(700)이라 연보라(경조사)·연파랑(건강검진)과 섞일 일이 없다.
 * 🔵 연한 `bg-fuchsia-200` 로 두었던 것을 쓰는 분이 **「너무 밝다」**고 하셨다 —
 * 되돌리지 마라.
 */
export const TRIP_OVERSEAS_CHIP = "bg-fuchsia-700 text-white border-fuchsia-800";

/** 🔴 색을 고르는 자리는 여기 하나다. 화면에서 다시 `OVERSEAS` 를 비교하지 않는다. */
export function tripColor(type: string): string {
  return isOverseasTrip(type) ? TRIP_OVERSEAS_CHIP : TRIP_CHIP;
}

/**
 * 막대에 적을 글자 — 🔵 쓰는 분이 정한 「거래처 · 납품자」(기타 출장이면
 * 「방문처 · 출장자」). **이름표는 안 붙인다**(값만 적는다).
 *
 * 🔴 납품자가 비어 있으면 구분자도 없다. `거래처 · ` 로 끝나는 막대는 뒤에
 * 무언가 잘려 나간 것처럼 보인다.
 *
 * 🔵 둘 다 비는 일은 없어야 한다(저쪽에서 거래처는 필수 칸이다). 그래도 비면
 * **구분 이름**으로 물러선다 — 빈 막대는 아무 글자도 없는 유령이 된다.
 */
export function tripBarText(row: TripRow): string {
  const text = [row.customer, row.deliverer].filter((v) => v !== "").join(" · ");
  return text === "" ? tripTypeLabel(row.type) : text;
}

/* ------------------------------------------------------------------ */
/* 덩어리 — 🔴 연이어 며칠이면 하나로 (2026-12-02, 쓰는 분 요청)         */
/* ------------------------------------------------------------------ */

/*
 * ── 🔴 「연이어 며칠」이 가리키는 경우가 **둘**이다 ───────────────────────
 *  (가) 기간 건 : `endDate` 가 있는 줄(기타 출장). 한 줄이 여러 날에 걸친다.
 *  (나) 하루짜리가 연달아 : RF·MB·CABLE 은 **구조상 하루짜리**라(저쪽 화면이
 *       endDate 를 기타 출장에만 채운다), 사흘 납품은 **날짜마다 줄이 따로**
 *       들어온다. 쓰는 분 눈에는 (가)와 똑같은 「연이어 사흘」이다.
 * 아래 `tripRuns` 는 둘을 **같은 셈 한 번**으로 다룬다 — 줄을 날짜로 펼친 뒤
 * (가·나의 차이가 여기서 사라진다) 이어진 날을 묶는다.
 *
 * ── 🔴 무엇을 「같은 것」으로 보는가 ──────────────────────────────────────
 * **구분 + 거래처 + 납품자** 셋이 같아야 한 덩어리다(`tripRunKey`).
 *   · 제품명·L/N·S/N·수량은 **일부러 뺐다**: 한 줄이 제품 한 대라 같은 납품
 *     안에서도 줄마다 다르다. 넣으면 같은 납품이 대수만큼 쪼개져, 묶으라는
 *     요청이 사실상 아무 일도 안 하게 된다.
 *   · 사이트·비고도 뺐다: 같은 거래처의 같은 납품에서 줄마다 달라질 수 있다.
 *   · **구분(type)은 넣었다**: 기타 출장은 색이 갈려서(TRIP_OVERSEAS_CHIP) 한
 *     덩어리로 그릴 수가 없고, RF 와 Cable 은 애초에 다른 일이다.
 * 🔴 **넓게 묶는 쪽이 더 나쁘다** — 다른 건이 하나로 보이면 사람이 그걸로
 * 일정을 짠다. 좁게 잡고, 모자라면 넓히는 쪽으로 간다.
 */

/**
 * 열쇠를 잇는 글자 — **사람이 적는 값에는 절대 안 들어가는 것**(ASCII 31, 칸
 * 구분자)이다.
 *
 * 🔴 공백이나 `·` 로 이으면 「가나 · 홍길동」과 「가나 홍 · 길동」이 **같은
 * 열쇠**가 되어 다른 건이 한 덩어리로 묶인다 — 묶는 쪽으로 틀리는 것이 가장
 * 나쁜 쪽이다.
 * 🔵 글자 코드로 적는 까닭: 소스에 보이지 않는 제어문자를 그대로 박아 두면
 * 편집기·git 이 그 파일을 이진 파일로 보고, 다음 사람이 지우기도 어렵다.
 */
const RUN_KEY_SEP = String.fromCharCode(31);

/** 한 덩어리로 볼 열쇠. 🔴 좁게 — 구분 + 거래처 + 납품자. */
export function tripRunKey(row: TripRow): string {
  return [row.type, row.customer, row.deliverer].join(RUN_KEY_SEP);
}

export type TripRun = {
  key: string;
  text: string;
  isOverseas: boolean;
  /** 🔴 **보이는 범위 안에서** 이 덩어리가 차지한 날들. 반드시 이어져 있다. */
  days: string[];
  /** 날짜마다 그날의 줄들. */
  rowsByDay: Map<string, TripRow[]>;
  /** 실제 시작·끝(화면 밖까지). 툴팁의 기간은 이 값으로 적는다. */
  first: string;
  last: string;
  /** 화면 밖으로 이어지는가 — 이어지면 그쪽 모서리를 둥글리지 않는다. */
  continuesBefore: boolean;
  continuesAfter: boolean;
};

/**
 * 줄들을 **덩어리**로. 보이는 범위(`from`~`to`)로 자른 뒤, 열쇠가 같고 **날이
 * 이어진** 것만 한 덩어리로 묶는다.
 *
 * 🔴 **하루라도 비면 둘로 갈린다.** 12/1 과 12/3 에만 간 납품은 두 덩어리다 —
 * 이어 붙이면 12/2 에도 거기 있었던 것처럼 보인다.
 */
export function tripRuns(rows: readonly TripRow[], from: string, to: string): TripRun[] {
  // 1) 열쇠별로 「어느 날에 어떤 줄이」
  const byKey = new Map<string, Map<string, TripRow[]>>();
  for (const row of sortTrips(rows)) {
    const start = row.date < from ? from : row.date;
    const last = row.endDate || row.date;
    const end = last > to ? to : last;
    if (start > end) continue;
    const key = tripRunKey(row);
    let days = byKey.get(key);
    if (!days) {
      days = new Map<string, TripRow[]>();
      byKey.set(key, days);
    }
    for (const day of eachDay(start, end)) {
      const list = days.get(day) ?? [];
      list.push(row);
      days.set(day, list);
    }
  }

  // 2) 날짜를 **이어진 덩어리**로 쪼갠다
  const runs: TripRun[] = [];
  for (const [key, days] of byKey) {
    const sorted = [...days.keys()].sort();
    let chunk: string[] = [];
    const flush = () => {
      if (chunk.length === 0) return;
      runs.push(makeRun(key, chunk, days));
      chunk = [];
    };
    for (const day of sorted) {
      if (chunk.length > 0 && addDays(chunk[chunk.length - 1], 1) !== day) flush();
      chunk.push(day);
    }
    flush();
  }
  // 3) 글자도 기간도 똑같은 덩어리는 하나로 (아래 mergeTwinRuns 의 까닭)
  return mergeTwinRuns(runs);
}

function makeRun(key: string, days: string[], byDay: Map<string, TripRow[]>): TripRun {
  const rowsByDay = new Map<string, TripRow[]>();
  const rows: TripRow[] = [];
  for (const day of days) {
    const list = byDay.get(day) ?? [];
    rowsByDay.set(day, list);
    for (const row of list) if (!rows.includes(row)) rows.push(row);
  }
  // 🔴 기간은 **줄의 진짜 날짜**로 센다. 화면 범위로 자른 날로 세면 가장자리
  //    주에서 「4일짜리가 2일」로 적힌다 — 기간이 조용히 틀린 말을 하게 된다.
  let first = rows[0]?.date ?? days[0];
  let last = first;
  for (const row of rows) {
    if (row.date < first) first = row.date;
    const end = row.endDate || row.date;
    if (end > last) last = end;
  }
  const head = days[0];
  const tail = days[days.length - 1];
  return {
    key,
    text: tripBarText(rows[0]),
    isOverseas: isOverseasTrip(rows[0]?.type ?? ""),
    days,
    rowsByDay,
    first,
    last,
    continuesBefore: first < head,
    continuesAfter: last > tail,
  };
}

/**
 * 🔴 **글자도 기간도 똑같은 덩어리 둘은 하나로 합친다.**
 *
 * 저쪽의 한 줄은 제품 한 대라, 같은 거래처에 RF 두 대와 Cable 한 건을 같은 날
 * 납품하면 열쇠가 둘인데 막대에 적히는 글자는 「거래처 · 납품자」로 **똑같다.**
 * 나란히 두 줄로 세우면 똑같이 생긴 막대가 둘 선다 — 다른 일처럼 보이지도,
 * 같은 일처럼 보이지도 않는다.
 *
 * 🔴 **기간이 다르면 안 합친다** — 길이가 다른 막대를 하나로 만들 수가 없고,
 * 이틀짜리와 하루짜리는 실제로 다른 일이다.
 */
function mergeTwinRuns(runs: readonly TripRun[]): TripRun[] {
  const out: TripRun[] = [];
  for (const run of runs) {
    const twin = out.find(
      (r) =>
        r.text === run.text &&
        r.isOverseas === run.isOverseas &&
        r.first === run.first &&
        r.last === run.last &&
        r.days.length === run.days.length,
    );
    if (!twin) {
      out.push(run);
      continue;
    }
    for (const [day, rows] of run.rowsByDay) {
      twin.rowsByDay.set(day, [...(twin.rowsByDay.get(day) ?? []), ...rows]);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 막대 — 🔴 칸 경계를 넘어 이어지는 한 덩어리 (2026-12-02 두 번째 요청)  */
/* ------------------------------------------------------------------ */

/*
 * ── 🔴 왜 「칸마다 조각」이 아니라 **막대 하나**인가 ──────────────────────
 * 처음에는 날마다 조각을 세우고 모서리를 안 둥글려 이어 보이게 했다. 쓰는 분이
 * 쓰시는 달력(스크린샷)은 **칸 경계가 아예 안 보이는 긴 막대 하나**였고,
 * 「이런 식이였어」가 그 뜻이었다. 조각 방식으로는 칸 사이의 세로줄과 칸마다
 * 다른 세로 위치 때문에 결코 그렇게 보이지 않는다(그 한계를 앞서 보고했다).
 *
 * ── 🔴 그래서 좌표계를 **칸(td) 으로** 옮겼다 ────────────────────────────
 * 막대는 `<td>` 의 자식으로 **절대 위치**를 잡고, 제 칸을 넘어 옆 칸 위로
 * 뻗는다. 표 그리기 차례가 「칸 배경·테두리 → 칸 안의 내용」이라(CSS 2.2
 * §17.5.1) 막대는 **칸 사이 세로줄 위에 덧그려진다** — 경계가 사라진다.
 *
 * ── 🔴 그런데 폭·높이 셈에 **화면 폭 조건(md:)을 들여오면 안 된다** ───────
 * test-calendar-width.ts 의 ⑤ 가 「달력이 쓰는 화면 폭 조건은 이 다섯뿐」을
 * 못 박는다. 그 시험은 **휴가 딱지가 칸을 밀어내지 않는가**를 지키는 것이고
 * 느슨하게 고쳐서는 안 되므로, 막대 쪽을 **조건 없이** 풀었다:
 *   · 가로: 칸(td) 기준 퍼센트다. `n * 100% + (n-1)px` — 더하는 1px 은 칸
 *     사이에서 겹쳐진 테두리 한 줄이고, **화면 폭과 무관한 상수**다.
 *     (Link 안쪽 여백 p-1/md:p-1.5 로 재면 값이 breakpoint 마다 달라진다.
 *      그래서 여백 **바깥**인 td 좌표계를 쓴다.)
 *   · 세로: 아래에서부터 px 상수로 쌓는다(아래 TRIP_BAR_* 셋).
 *
 * ── 🔴 휴가 딱지와 한 칸에서 어떻게 사느냐 ───────────────────────────────
 * 막대는 **칸 아래쪽**에 선다. 칸 안(Link)은 `padding-bottom` 으로 **딱 그만큼**
 * 비워 둔다 — 그래서 휴가 딱지가 막대에 가려지지 않는다. 비우는 높이는 **그 주
 * 전체가 같은 값**이고, 표의 한 줄은 칸 높이가 다 같으므로 막대의 세로 위치가
 * **주 안에서 자동으로 일직선**이 된다. 🔵 앞서 보고한 한계(「휴가 건수가 날마다
 * 달라 세로 위치가 어긋난다」)가 여기서 사라진다 — 위에서부터 쌓지 않고
 * **아래에서부터** 쌓기 때문이다.
 *
 * 🔴 휴가 딱지는 **그대로 딱지**다. 휴가까지 막대로 바꾸는 것은 이 요청 밖이고
 * (`test:calendar`·`test:leave` 를 통째로 흔든다), 쓰는 분도 그 말씀은 없었다.
 */

/** 막대 한 줄의 높이(px). 11~12px 글자가 들어가는 가장 작은 값. */
export const TRIP_BAR_HEIGHT = 18;
/** 막대 사이 틈(px). */
export const TRIP_BAR_GAP = 2;
/** 칸 아래 끝에서 띄우는 거리(px). Link 의 p-1(4px)과 같은 값으로 맞췄다. */
export const TRIP_BAR_INSET = 4;
/** 한 레인이 차지하는 높이(px). */
export const TRIP_BAR_LANE = TRIP_BAR_HEIGHT + TRIP_BAR_GAP;

/**
 * 한 주에 쌓을 막대 줄 수의 상한.
 *
 * 🔴 레인마다 칸 높이를 그만큼 먹는다(h-28 = 112px). 셋이면 60px 이라 날짜와
 * 휴가 딱지 자리가 남는다. 넘치는 막대는 그리지 않고 **그 날 칸에 「+n건 더」**로
 * 적는다(`hiddenTripCountOn`) — 휴가 딱지가 넘칠 때 쓰는 말과 같은 꼴이다.
 */
export const MAX_TRIP_LANES = 3;

export type TripBar = {
  /** 이 주에서 이 막대의 열쇠(덩어리 열쇠 + 시작한 날). */
  key: string;
  /** 🔵 **막대 맨 앞에 한 번만** 적는다. 주가 바뀌면 새 막대라 거기서 다시 적힌다. */
  text: string;
  isOverseas: boolean;
  /** 0 = 맨 위 줄. */
  lane: number;
  /** 이 주에서 시작하는 칸(0 = 일요일). */
  startIndex: number;
  /**
   * 🔴 이 주에서 **마지막으로 덮는 칸**. 막대를 **여기에 매단다**(startIndex 가
   * 아니다 — 까닭은 아래 `tripBarStyle` 머리말의 「그리는 차례」).
   */
  endIndex: number;
  /** 이 주에서 차지하는 칸 수. */
  span: number;
  /** 덩어리 전체의 시작/끝인가 — 주 경계나 화면 밖으로 이어지는 쪽은 false. */
  isStart: boolean;
  isEnd: boolean;
  /** 이 주에서 덮는 날들. */
  days: string[];
  /** 날짜마다 묶인 줄 수(「+n건 더」가 센다). */
  rowCountByDay: Record<string, number>;
};

export type TripWeek = {
  /** 이 주에 선 막대들. 레인 배정이 끝나 있다. */
  bars: TripBar[];
  /** 🔴 이 주의 **모든 칸**이 아래에 비워 둘 레인 수. */
  lanes: number;
};

/**
 * 주마다 막대를 놓는다. 열쇠는 그 주의 첫 날(`week[0]`).
 *
 * 🔴 **주 경계에서 막대를 자른다.** 한 덩어리가 토요일을 넘어가면 다음 주에
 * 새 막대가 되고, 그 막대도 제 맨 앞에 글자를 적는다 — 주마다 「이게 무슨
 * 일정인지」가 한 번은 보인다(앞선 판에서 일요일에 글자를 다시 적던 규칙이
 * 여기서는 **구조가 되어** 저절로 지켜진다).
 *
 * 🔴 레인 배정은 **먼저 시작한 것이 위**다. 같은 날 시작하면 긴 것이 위 — 긴
 * 막대가 위에 있어야 다음 날에도 같은 줄에 있어 가로로 읽힌다.
 */
export function tripWeeksOf(
  rows: readonly TripRow[],
  weeks: readonly (readonly string[])[],
): Map<string, TripWeek> {
  const out = new Map<string, TripWeek>();
  if (weeks.length === 0) return out;

  // 🔵 묻는 범위와 그리는 범위를 **같은 값**에서 뽑는다 — 달력이 그리는 첫 날과
  //    마지막 날이 곧 덩어리를 자르는 범위다.
  const first = weeks[0][0];
  const last = weeks[weeks.length - 1][weeks[weeks.length - 1].length - 1];
  const runs = tripRuns(rows, first, last);

  for (const week of weeks) {
    const head = week[0];
    const tail = week[week.length - 1];
    const bars: TripBar[] = [];

    for (const run of runs) {
      const days = run.days.filter((d) => d >= head && d <= tail);
      if (days.length === 0) continue;
      const rowCountByDay: Record<string, number> = {};
      for (const day of days) rowCountByDay[day] = (run.rowsByDay.get(day) ?? []).length;
      bars.push({
        key: `${run.key}@${days[0]}`,
        text: run.text,
        isOverseas: run.isOverseas,
        lane: 0,
        startIndex: week.indexOf(days[0]),
        endIndex: week.indexOf(days[days.length - 1]),
        span: days.length,
        // 🔴 주 경계로 잘린 쪽·화면 밖으로 이어지는 쪽은 **끝이 아니다**(모서리를 둥글리지 않는다)
        isStart: days[0] === run.days[0] && !run.continuesBefore,
        isEnd: days[days.length - 1] === run.days[run.days.length - 1] && !run.continuesAfter,
        days,
        rowCountByDay,
      });
    }

    bars.sort(
      (a, b) => a.startIndex - b.startIndex || b.span - a.span || a.text.localeCompare(b.text, "ko"),
    );

    // 레인 배정: 그 레인이 이미 차 있는 칸까지는 못 들어간다
    const laneFilledUntil: number[] = [];
    for (const bar of bars) {
      let lane = 0;
      while (lane < laneFilledUntil.length && laneFilledUntil[lane] > bar.startIndex) lane += 1;
      bar.lane = lane;
      laneFilledUntil[lane] = bar.startIndex + bar.span;
    }

    out.set(head, {
      bars,
      lanes: Math.min(laneFilledUntil.length, MAX_TRIP_LANES),
    });
  }
  return out;
}

/** 그 주에 그릴 막대만(상한을 넘은 레인은 「+n건 더」로 간다). */
export function visibleTripBars(week: TripWeek | undefined): TripBar[] {
  return (week?.bars ?? []).filter((bar) => bar.lane < MAX_TRIP_LANES);
}

/**
 * 막대 하나가 **이 주에서** 덮는 줄 수(= 납품 건수).
 *
 * 🔴 **왜 수를 적어야 하나**(2026-12-02 사용자 지적): tripRunKey 가 갈래·거래처·
 * 납품자만 보므로 **같은 날 같은 거래처에 두 대를 넣으면 한 막대**가 된다. 그러면
 * 오른쪽 기둥은 「출장 3건」인데 달력에는 **막대가 둘**이라 수가 어긋나 보인다.
 * 🔵 묶음 자체는 그대로 둔다 — 「연이어 며칠이면 한 덩어리로」가 쓰는 분의 요청이다.
 *    대신 **막대에 건수를 적어** 합이 몇인지 글자로 보이게 한다.
 *
 * 🔴 주 경계에서 잘린 막대는 **그 주의 몫만** 센다 — 막대가 주마다 따로 서기
 * 때문이다. 한 막대에 전체 수를 적으면 두 주에 같은 수가 두 번 적혀 더 늘어 보인다.
 */
export function tripBarRowCount(bar: Pick<TripBar, "rowCountByDay">): number {
  let n = 0;
  for (const day of Object.keys(bar.rowCountByDay)) n += bar.rowCountByDay[day] ?? 0;
  return n;
}

/**
 * 그 날 칸에 적을 **접힌 줄 수**. 상한을 넘어 안 그려진 막대들이 그날 덮고 있는
 * 줄을 센다.
 *
 * 🔵 휴가는 「+n명 더」, 출장은 「+n건 더」다 — 세는 것이 사람이 아니라 납품
 * 한 건(제품 한 대)이라서, 같은 말로 적으면 사람 수로 읽힌다.
 */
export function hiddenTripCountOn(week: TripWeek | undefined, day: string): number {
  let n = 0;
  for (const bar of week?.bars ?? []) {
    if (bar.lane < MAX_TRIP_LANES) continue;
    n += bar.rowCountByDay[day] ?? 0;
  }
  return n;
}

/**
 * 칸 안(Link)이 **아래에 비워 둘 자리**. 막대가 휴가 딱지를 가리지 않게 한다.
 *
 * 🔴 그 주의 **모든 칸**에 같은 값을 준다 — 한 칸이라도 빠지면 그 칸의 딱지가
 * 막대 밑에 깔린다. 막대가 없는 주에는 `undefined`(= 예전 그대로 p-1/md:p-1.5).
 */
export function tripLaneReserveStyle(week: TripWeek | undefined): { paddingBottom: string } | undefined {
  const lanes = week?.lanes ?? 0;
  if (lanes === 0) return undefined;
  return { paddingBottom: `${TRIP_BAR_INSET + lanes * TRIP_BAR_LANE}px` };
}

/**
 * 막대 하나의 자리와 크기.
 *
 * ── 🔴 **오른쪽에 매단다**(`right: 0`). 그리는 차례 때문이다 ──────────────
 * 2026-12-02 실제 결함: **선택한 날의 막대가 사라졌고**(파란 배경 `bg-sky-50`),
 * **토요일 칸의 막대만 연했다**(반투명 배경 `bg-red-50/60`). 자료는 멀쩡했고
 * 오른쪽 기둥에는 그 건이 그대로 떠 있었다 — 그리는 쪽만의 문제였다.
 *
 * 까닭: 막대가 칸을 넘어 뻗게 하려고 **모든 칸(td)에 `relative` 를 줬다.** 그
 * 순간 칸은 「위치 잡힌 요소」가 되어 **나무 순서대로** 그려지고(CSS 2.2 §E.2
 * 8단계), **나중 칸의 배경이 앞 칸에서 뻗어 나온 막대를 덮는다.** 칸 배경은
 * 셋뿐이라 증상이 정확히 셋으로 갈렸다:
 *   · 선택한 칸 `bg-sky-50` (불투명)   → 막대가 **사라진다**
 *   · 주말·공휴일 `bg-red-50/60`      → 막대가 **연해진다**
 *   · 달 밖 `bg-slate-50/70`          → 막대가 **연해진다**
 *   · 그 밖(배경 없음)                 → 멀쩡하다
 *
 * 그래서 막대를 **마지막으로 덮는 칸**에 매달고 왼쪽으로 뻗게 했다. 그 칸은
 * 자기가 덮는 칸들보다 **언제나 나중에** 그려지므로, 덮는 칸이 무슨 배경을
 * 쓰든 막대가 그 위에 온다.
 *
 * 🔵 `z-index` 로 올리지 **않는다.** 그 길도 되지만 **머리말과 다투게 된다** —
 * 머리말은 `sticky top-0 z-30` 이다(components/AppHeader.tsx 실측). 막대에 z 를
 * 걸기 시작하면 「얼마까지가 안전한가」를 저쪽 값에 맞춰 외워야 하고, 저쪽이
 * 바뀌는 날 **스크롤할 때만** 드러나는 결함이 된다. 매다는 쪽을 바꾸면 그 다툼이
 * 아예 없다 — 막대는 z 없이 제 칸 차례에 그려진다.
 *
 * 🔴 **가로는 칸 기준 퍼센트**다. `span * 100%` 는 칸 사이에서 겹쳐진 테두리
 * 한 줄씩(span-1 개)만큼 짧으므로 그만큼 되더한다. 🔴 이 1px 은 화면 폭과
 * 상관없는 상수라 `md:` 가 필요 없다(이 묶음 머리말).
 *
 * 🔴 **세로는 아래에서부터** 쌓는다. 레인 0 이 맨 위이므로 아래에서 센 칸수는
 * `lanes - 1 - lane` 이다. 같은 주의 모든 칸이 같은 `lanes` 를 쓰므로 막대들이
 * 한 줄로 선다.
 */
export function tripBarStyle(
  bar: Pick<TripBar, "span" | "lane">,
  lanes: number,
): { right: string; width: string; bottom: string; height: string } {
  const extra = bar.span - 1;
  return {
    // 🔴 `left` 를 함께 주지 마라 — 둘 다 주면 width 가 무시되고 칸 하나에 갇힌다.
    right: "0",
    width: extra === 0 ? "100%" : `calc(${bar.span} * 100% + ${extra}px)`,
    bottom: `${TRIP_BAR_INSET + Math.max(0, lanes - 1 - bar.lane) * TRIP_BAR_LANE}px`,
    height: `${TRIP_BAR_HEIGHT}px`,
  };
}

/**
 * 막대의 색과 **모서리**.
 *
 * 🔴 이어지는 쪽 모서리를 **안 둥글린다** — 주 경계에서 잘린 막대가 다음 주로
 * 이어진다는 표시이고, 화면 밖으로 나가는 쪽도 마찬가지다.
 *   하루짜리/한 주에서 끝 : 네 귀 다 둥글다
 *   시작만 : 왼쪽만 · 끝만 : 오른쪽만 · 가운데 : 네 귀 다 각지다
 */
export function tripBarClass(bar: Pick<TripBar, "isOverseas" | "isStart" | "isEnd">): string {
  const color = bar.isOverseas ? TRIP_OVERSEAS_CHIP : TRIP_CHIP;
  if (bar.isStart && bar.isEnd) return `${color} rounded`;
  if (bar.isStart) return `${color} rounded-l`;
  if (bar.isEnd) return `${color} rounded-r`;
  return color;
}
