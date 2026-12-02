/**
 * ============================================================================
 * RF 이슈관리에 출장 일정을 물으러 가는 **유일한 자리** (2026-12-02)
 * ============================================================================
 * 판단은 옆 `feed.ts` 에 있고 여기에는 **망을 타는 일만** 있다 — 주소를 만들고,
 * 자격을 머리말에 싣고, 답을 넘긴다. 나누어 둔 까닭은 그 파일 머리말에 있다.
 *
 * ── 🔴 어떤 일이 있어도 던지지 않는다 ─────────────────────────────────────
 * 이 함수는 **첫 화면(달력)이 그릴 때마다** 지난다. 저쪽이 죽었든·거절했든·
 * 주소가 틀렸든·설정이 빠졌든 여기서 던지면 **휴가 달력이 통째로 500** 이 된다.
 * 출장은 이 사이트에 얹은 것이지 이 사이트의 본업이 아니다.
 * (auth/oidc.ts 의 `fetchPortalNotifications` 와 같은 처신이고, 그쪽 머리말이
 * 같은 말을 더 길게 적어 두었다.)
 *
 * ── 🔴 그렇다고 **조용히 빈 목록**이 되지도 않는다 ────────────────────────
 * 못 가져온 것은 `status: "unreachable"` 로 돌아가고 달력이 그 사실을 한 줄로
 * 보여 준다. 알림 종은 비어 있어도 그만이지만(저쪽은 `degraded` 를 들고만
 * 있다), 달력의 「출장 없음」은 **사람이 일정을 짜는 근거**가 된다.
 *
 * ── 🔴 로그에 업무 내용을 남기지 않는다 ───────────────────────────────────
 * 남기는 것은 오류의 **종류**(TimeoutError·TypeError …)나 **상태 코드**뿐이다.
 * 거래처·사람 이름은 물론 건수도 안 적는다 — 이 집의 기존 통로가 전부 그렇게
 * 한다(api/integration/delegations/route.ts, oidc.ts). 자격(토큰)은 어디에도
 * 찍지 않는다.
 * ============================================================================
 */

import { env } from "@/lib/env";
import { readTripsPayload, type TripFeed } from "./feed";

/**
 * 🔵 **이 경로는 저쪽이 정했다**(dss-trouble 의 tools/trips-api.js 의
 * `TRIPS_FEED_PATH`). 글자가 한 자라도 다르면 404 이고, 404 는 아래에서
 * 「못 가져왔다」로 보인다 — 저 집이 경로를 바꾸면 여기도 함께 고쳐야 한다.
 */
const TRIPS_FEED_PATH = "/api/integration/trips";

/**
 * 기다릴 시간.
 *
 * 🔴 **달력이 뜨는 길 위에 있다.** 저쪽이 느려지면 휴가 달력이 그만큼 늦게
 * 뜬다 — 알림 종이 포털을 기다리는 시간(oidc.ts 의 NOTIFICATIONS_TIMEOUT_MS,
 * 2초)과 같은 값으로 둔다. 넘으면 출장만 빠지고 달력은 그대로 뜬다.
 */
const TRIPS_TIMEOUT_MS = 2000;

const NOT_CONFIGURED: TripFeed = { status: "not-configured", trips: [] };
const UNREACHABLE: TripFeed = { status: "unreachable", trips: [] };

/**
 * `from`~`to` 와 **겹치는** 출장을 가져온다(양 끝 포함).
 *
 * 🔵 겹침 판정은 저쪽이 한다 — `date <= to && (endDate || date) >= from`
 * (tools/trips-api.js 의 `tripsBetween`). 사람이 쓰는 저쪽 화면과 **같은 함수**라
 * 「화면에는 있는데 달력에는 없는 날」이 생기지 않는다.
 *
 * 🔴 부를 때는 달력에 **실제로 그려지는 첫 날~마지막 날**을 넘긴다. 그 달
 * 1일~말일로 물으면 앞뒤 달이 걸친 **가장자리 주가 빈다**(부르는 쪽 참조).
 */
export async function fetchTrips(from: string, to: string): Promise<TripFeed> {
  const base = env.tripsApiBaseUrl;
  const token = env.tripsApiToken;
  // 🔵 둘 중 하나라도 없으면 **아예 나가지 않는다.** 자격 없이 두드려 봐야
  //    저쪽은 401 로 거절하고(그 집은 토큰이 안 적혀 있으면 503 으로 닫는다),
  //    우리 쪽 서버 기록에만 거절이 쌓인다.
  if (!base || !token) return NOT_CONFIGURED;

  const url = `${base}${TRIPS_FEED_PATH}?${new URLSearchParams({ from, to }).toString()}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        // 🔴 **머리말로만** 보낸다. 쿼리에 실으면 저쪽 접근 기록과 중간
        //    장비의 로그에 그대로 남아, 한 번 실리면 그 값을 다시 발급해야
        //    한다(저쪽도 쿼리로 온 자격은 아예 안 읽고 401 로 돌려보낸다).
        authorization: `Bearer ${token}`,
        accept: "application/json",
      },
      // 사람마다 다른 값이 아니라 **지금 그 주의 일정**이다. 그래도 담아 두지
      // 않는다 — 저쪽 화면에서 방금 고친 일정이 바로 보여야 한다.
      cache: "no-store",
      signal: AbortSignal.timeout(TRIPS_TIMEOUT_MS),
    });
  } catch (error) {
    console.error(
      "[trips] 출장 일정을 물어보지 못했습니다:",
      error instanceof Error ? error.name : "unknown",
    );
    return UNREACHABLE;
  }

  if (!response.ok) {
    // 거절 본문에는 저쪽의 설정 이야기가 실릴 수 있다. 상태만 남긴다.
    console.error("[trips] 출장 통로 거절:", response.status);
    return UNREACHABLE;
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    console.error("[trips] 출장 응답을 읽지 못했습니다.");
    return UNREACHABLE;
  }

  const trips = readTripsPayload(body);
  if (!trips) {
    // 🔴 200 인데 모양이 아니다. **빈 목록으로 흘려보내지 않는다** — 그러면
    //    화면이 「출장 없음」이라고 참말처럼 말한다(feed.ts 의 readTripsPayload).
    console.error("[trips] 출장 응답의 모양이 약속과 다릅니다.");
    return UNREACHABLE;
  }

  return { status: "ok", trips };
}
