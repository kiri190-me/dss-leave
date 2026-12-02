import Link from "next/link";

import { BalanceCard } from "@/components/BalanceCard";
import { StatusBadge, TypeChip } from "@/components/badges";
import { requireViewer } from "@/lib/auth/guards";
import { japanHolidaysBetween } from "@/lib/jp-holidays";
import {
  calendarWeeks,
  dayOfWeek,
  formatDay,
  formatRange,
  formatYm,
  isYm,
  isYmd,
  shiftYm,
  todayKst,
  ymOf,
} from "@/lib/dates";
import {
  calendarEntries,
  getBalance,
  loadHolidays,
  pendingCountFor,
  type CalendarEntry,
} from "@/lib/leave/data";
import { TYPE_CHIP, TYPE_SHORT, formatDays } from "@/lib/leave/labels";
import { LEAVE_TYPE_INFO, workdaysBetween } from "@/lib/leave/rules";
import { fetchTrips } from "@/lib/trips/client";
import {
  TRIP_CHIP,
  TRIP_OVERSEAS_CHIP,
  delivererLabel,
  hiddenTripCountOn,
  tripBarClass,
  tripBarRowCount,
  tripBarStyle,
  tripColor,
  tripDetailLines,
  tripFeedNotice,
  tripLaneReserveStyle,
  tripPeriodLabel,
  tripTypeLabel,
  tripWeeksOf,
  tripsByDay,
  visibleTripBars,
} from "@/lib/trips/feed";

const WEEK_HEAD = ["일", "월", "화", "수", "목", "금", "토"];
const MAX_CHIPS = 4;

/** 첫 화면: 이번 달 달력 + 내 남은 휴가 */
export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const sp = await searchParams;
  const today = todayKst();
  const ym = typeof sp.ym === "string" && isYm(sp.ym) ? sp.ym : ymOf(today);
  const selected = typeof sp.date === "string" && isYmd(sp.date) ? sp.date : null;

  const weeks = calendarWeeks(ym);
  const from = weeks[0][0];
  const to = weeks[weeks.length - 1][6];

  const [holidays, entries, balance, pendingCount, tripFeed] = await Promise.all([
    loadHolidays(from, to),
    calendarEntries(from, to, viewer),
    viewer.employee ? getBalance(viewer.employee) : Promise.resolve(null),
    pendingCountFor(viewer),
    /*
      🔴 그 달 1일~말일이 아니라 **화면에 실제로 그려지는 첫 날~마지막 날**로
      묻는다. 달력은 주 단위로 잘라 앞뒤 달의 날짜까지 보여 주므로(위
      calendarWeeks), 달 경계로 물으면 **가장자리 주가 조용히 빈다** — 휴가·
      공휴일도 같은 from·to 로 읽어 온다.

      🔴 RF 이슈관리가 죽어도 여기서 던지지 않는다(lib/trips/client.ts). 못
      가져오면 빈 목록 + 「못 물어봤다」가 와서 아래 한 줄로 그려진다.
    */
    fetchTrips(from, to),
  ]);

  const holidayName = new Map(holidays.map((h) => [h.day, h.name]));
  // 거래처 교산(일본)의 법정 휴일. 표시만 하고 한국 휴가 계산에는 쓰지 않는다
  const kyosan = japanHolidaysBetween(from, to);
  const holidaySet = new Set(holidayName.keys());

  // 휴가를 날짜별로 펼친다. 주말·공휴일에는 표시하지 않는다.
  const byDay = new Map<string, CalendarEntry[]>();
  for (const e of entries) {
    const days = LEAVE_TYPE_INFO[e.leaveType].halfDay
      ? [e.startDate]
      : workdaysBetween(e.startDate < from ? from : e.startDate, e.endDate > to ? to : e.endDate, holidaySet);
    for (const d of days) {
      const list = byDay.get(d) ?? [];
      list.push(e);
      byDay.set(d, list);
    }
  }

  const selectedEntries = selected ? (byDay.get(selected) ?? []) : [];

  /*
    출장도 날짜별로 펼친다. 🔴 펴는 셈은 lib/trips/feed.ts 에 있다 — 휴가와
    달리 **주말·공휴일을 건너뛰지 않는다**(토요일에 떠나는 출장이 있고, 출장은
    휴가 일수를 세지도 않는다). 까닭은 그 함수 머리말에.
  */
  const tripsByDate = tripsByDay(tripFeed.trips, from, to);
  /*
    🔴 달력 칸에 서는 것은 **줄이 아니라 막대**다(2026-12-02 요청: 「연이어
    몇일이면 한덩어리로」 + 쓰는 분이 보여 준 달력 모양). 이어진 날을 묶는 셈 ·
    무엇을 같은 것으로 보는가 · 주 경계에서 자르기 · 레인 쌓기 · 자리와 크기는
    전부 lib/trips/feed.ts 에 있다 — 여기서는 **받아 그리기만** 한다.
    🔵 오른쪽 기둥은 그대로 **줄 단위**다 — 누르는 자리는 L/N·S/N 이 줄마다
    다른 바로 그 자리라 묶으면 안 된다.
  */
  const tripWeeks = tripWeeksOf(tripFeed.trips, weeks);
  const tripNotice = tripFeedNotice(tripFeed.status);
  const selectedTrips = selected ? (tripsByDate.get(selected) ?? []) : [];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-xl font-semibold text-slate-900">{formatYm(ym)}</h1>
          <Link
            href={`/?ym=${shiftYm(ym, -1)}`}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm text-slate-600 hover:bg-slate-50"
            aria-label="이전 달"
          >
            ◀
          </Link>
          <Link
            href={`/?ym=${shiftYm(ym, 1)}`}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm text-slate-600 hover:bg-slate-50"
            aria-label="다음 달"
          >
            ▶
          </Link>
          {ym !== ymOf(today) && (
            <Link
              href="/"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm text-slate-600 hover:bg-slate-50"
            >
              이번 달
            </Link>
          )}
          <Legend />
        </div>

        {/*
          🔴 2026-10-22, 쓰는 분 요청: 폰에서 **토요일 칸이 화면 밖으로 잘렸다.**
          「가로폭이 줄더라도 잘려 보이지 않도록」이 요청이라, 최소폭을 768px 이상
          에서만 건다. 넓은 화면은 예전 그대로이고(아래 md 조건), 폰에서는 표가
          `w-full` 을 따라 줄어들어 일곱 칸이 다 들어온다.

          🔴 감싼 상자의 `overflow-x-auto` 는 **지우지 않는다.** 1024px 부터는
          오른쪽에 300px 짜리 기둥이 서므로(이 화면 맨 위 grid) 달력 자리가
          720px 보다 좁아지는 구간이 있다 — 그때 가로로 미는 길이 필요하다.
          폰에서는 최소폭이 안 걸리니 넘칠 것이 없어 막대가 생기지 않는다.
        */}
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full table-fixed border-collapse md:min-w-[720px]">
            <thead>
              <tr>
                {WEEK_HEAD.map((w, i) => (
                  <th
                    key={w}
                    className={`border-b border-slate-200 py-2 text-xs font-semibold ${
                      i === 0 || i === 6 ? "text-red-600" : "text-slate-500"
                    }`}
                  >
                    {w}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week[0]}>
                  {week.map((d, dayIndex) => {
                    /*
                      🔴 막대는 **주 단위**다 — 한 덩어리가 토요일을 넘으면 다음 주에
                      새 막대가 되고 거기서 글자를 다시 적는다. 레인 수는 **그 주의
                      모든 칸이 같은 값**을 비워 둬야 막대가 일직선이 된다(feed.ts).

                      🔵 주 단위 값을 **칸마다 다시 찾는다.** 바깥(weeks.map)에서 한 번만
                      찾으면 이 묶음이 한 겹 더 들여쓰기되는데, 그러면
                      test-calendar-width.ts 가 날짜 동그라미의 className 을 **못 찾아
                      죽는다**(그 검사는 `className=` 과 날짜 글자 사이를 500자 안으로
                      본다 — 2026-12-02 에 실제로 걸렸다). Map 에서 꺼내는 값이라 싸다.
                    */
                    const tripWeek = tripWeeks.get(week[0]);
                    const lanes = tripWeek?.lanes ?? 0;
                    const laneReserve = tripLaneReserveStyle(tripWeek);
                    const inMonth = ymOf(d) === ym;
                    const holiday = holidayName.get(d);
                    const jp = kyosan.get(d);
                    const dow = dayOfWeek(d);
                    const list = byDay.get(d) ?? [];
                    /*
                      🔴 **마지막으로 덮는 칸**에서 그린다(시작 칸이 아니다). 칸이
                      relative 라 나중 칸의 배경이 앞 칸의 막대를 덮기 때문이다 —
                      선택한 날(파란 배경)에서 막대가 **사라지던** 결함이 그것이었다.
                      까닭 전부는 feed.ts 의 tripBarStyle 머리말에 있다.
                    */
                    const bars = visibleTripBars(tripWeek).filter((b) => b.endIndex === dayIndex);
                    const hiddenTrips = hiddenTripCountOn(tripWeek, d);
                    const isToday = d === today;
                    const isSelected = d === selected;
                    // 빨간날: 주말(토·일)과 공휴일·회사 휴무일 (근로자의 날 등 휴일 목록에 있는 날)
                    const isRedDay = Boolean(holiday) || dow === 0 || dow === 6;
                    return (
                      <td
                        key={d}
                        /* 🔴 relative 는 막대의 기준 칸이다 — 막대가 이 칸을 넘어 옆으로 뻗는다 */
                        className={`relative h-28 border-b border-r border-slate-100 align-top last:border-r-0 ${
                          isSelected
                            ? "bg-sky-50"
                            : !inMonth
                              ? "bg-slate-50/70"
                              : isRedDay
                                ? "bg-red-50/60"
                                : ""
                        }`}
                      >
                        {/*
                          🔵 폰에서 한 칸은 46px 남짓이다(360px - 본문 좌우 여백
                          32px - 상자 테두리 2px, 그것을 일곱으로 나눈 값). 안쪽
                          여백을 6px 에서 4px 로 줄여 글자 자리를 넓힌다 —
                          768px 부터는 md 쪽이 예전 값을 그대로 되돌린다.
                        */}
                        <Link
                          href={`/?ym=${ym}&date=${d}`}
                          scroll={false}
                          className="flex h-full flex-col gap-0.5 p-1 hover:bg-slate-50 md:gap-1 md:p-1.5"
                          /*
                            🔴 막대가 설 자리를 **아래에 비워 둔다.** 그 주의 모든
                            칸에 같은 값이 들어가야(위 laneReserve) 휴가 딱지가
                            막대 밑에 깔리지 않는다. 막대가 없는 주에는 undefined
                            라 예전과 글자 하나 다르지 않다.
                          */
                          style={laneReserve}
                        >
                          <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
                            {/*
                              🔴 날짜 숫자는 좁은 화면에서도 **줄이지 않는다.** 칸에서 가장
                              중요한 정보다. 동그라미는 24px 고정이라(h-6 min-w-6) 폰 칸의
                              글자 자리 38px 안에 들어간다 — 칸을 밀어내지 않는다.
                              test-calendar-width.ts 의 ③ 이 이 예산을 숫자로 지킨다.
                            */}
                            <span
                              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold ${
                                isToday
                                  ? "bg-slate-900 text-white"
                                  : isRedDay
                                    ? "text-red-600"
                                    : "text-slate-700"
                              } ${inMonth ? "" : "opacity-40"}`}
                            >
                              {Number(d.slice(8))}
                            </span>
                            {jp && (
                              // 🔴 폰에서 이 글자가 칸 밖으로 삐져나오던 자리다. 「(교산 휴무일)」은
                              //    11px 로도 60px 이 넘어 46px 칸에 안 들어가는데, 글자를 안 꺾는
                              //    울타리만 있고 빠져나갈 길이 없어 옆 칸 위에 그대로 덧그려졌다.
                              //    바로 아래 공휴일 이름이 쓰던 처방(칸 폭으로 자르고 말줄임)을
                              //    그대로 쓴다 — truncate 가 글자 안 꺾기를 이미 품고 있으므로
                              //    넓은 화면에서는 자를 것이 없어 예전과 같은 글자가 나온다.
                              //    잘려도 그 칸을 누르면 오른쪽에 일본어 이름까지 다 나온다.
                              <span
                                title={`교산 휴무일: ${jp.ja} (${jp.ko})`}
                                className={`max-w-full truncate text-[11px] font-medium text-red-600 ${inMonth ? "" : "opacity-40"}`}
                              >
                                (교산 휴무일)
                              </span>
                            )}
                            {holiday && (
                              <span className={`max-w-full truncate text-[11px] text-red-600 ${inMonth ? "" : "opacity-40"}`}>
                                {holiday}
                              </span>
                            )}
                          </span>
                          {list.slice(0, MAX_CHIPS).map((e) => (
                            <span
                              key={e.requestId}
                              title={`${e.employeeName} ${e.rankName} · ${LEAVE_TYPE_INFO[e.leaveType].label}${
                                e.pending ? ` (결재 중${e.turnLabel ? ` — ${e.turnLabel}` : ""})` : ""
                              }`}
                              className={`block truncate rounded border px-1 py-0.5 text-[11px] md:px-1.5 md:text-xs ${TYPE_CHIP[e.leaveType]} ${
                                e.pending ? "animate-pulse border-dashed" : ""
                              } ${e.isMine ? "font-semibold" : ""}`}
                            >
                              {e.employeeName} {TYPE_SHORT[e.leaveType]}
                              {e.pending && " · 대기"}
                            </span>
                          ))}
                          {list.length > MAX_CHIPS && (
                            // 딱지와 같은 처방. 「+12명 더」는 폰 칸에서도 겨우 들어가는 길이라
                            // 자를 길을 함께 둔다.
                            <span className="truncate text-[11px] text-slate-500 md:text-xs">+{list.length - MAX_CHIPS}명 더</span>
                          )}
                          {hiddenTrips > 0 && (
                            // 🔵 휴가는 「+n명 더」, 출장은 **「+n건 더」**다 — 세는 것이
                            //    사람이 아니라 납품 한 건(제품 한 대)이다. 레인 상한을
                            //    넘어 못 그린 막대가 이 날 덮고 있는 줄을 센다.
                            <span className="truncate text-[11px] text-slate-500 md:text-xs">+{hiddenTrips}건 더</span>
                          )}
                        </Link>
                        {/*
                          🔴 **막대는 Link 밖, 칸(td) 의 자식**이다. 그래야 칸 안쪽
                          여백(p-1/md:p-1.5)에 매이지 않고 **칸 경계를 넘어** 옆 칸
                          위로 이어진다 — 칸 배경·테두리는 칸 안의 내용보다 먼저
                          그려지므로 막대가 칸 사이 세로줄을 덮어 **경계가 사라진다.**

                          🔴 다만 **앞 칸이 아니라 뒤 칸에 매단다**(위 `endIndex`).
                          칸마다 relative 라 **나중 칸의 배경이 앞 칸의 막대를 덮기**
                          때문이다 — 그래서 선택한 날에서 막대가 사라지고 주말 칸에서
                          연해 보였다(2026-12-02 실제 결함, feed.ts 의 tripBarStyle).

                          🔴 `pointer-events-none` 인 까닭: 막대가 옆 칸들 **위에**
                          떠 있어서, 안 그러면 그 칸을 누를 수 없다. 누르는 것은
                          언제나 **그 날 칸**이고(「날짜를 누르면…」), 막대에 가려진
                          날을 눌러도 오른쪽 기둥에 그 출장이 그대로 나온다.

                          🔵 자리·크기 셈은 전부 feed.ts 의 tripBarStyle 에 있다.
                          여기 className 에는 **화면 폭 조건이 둘뿐**이고 둘 다 이미
                          달력이 쓰던 것이다(test-calendar-width.ts 의 ⑤ 목록).
                        */}
                        {bars.map((bar) => {
                          // 🔴 **건수는 이름 뒤에 그냥 붙이면 안 보인다** — 이름이 이미
                          //    잘리고 있어서(㈜아이씨디 · 허대리…) 뒤에 두면 영영 가려진다.
                          //    그래서 **이름만 줄이고 건수는 안 줄이는** 두 겹으로 짠다.
                          const barRows = tripBarRowCount(bar);
                          return (
                            <span
                              key={bar.key}
                              style={tripBarStyle(bar, lanes)}
                              /* 🔴 truncate 를 바깥에서 뗐다 — flex 안에서는 자식이 줄인다.
                                 바깥은 overflow-hidden·whitespace-nowrap 만 맡는다. */
                              className={`pointer-events-none absolute flex items-center overflow-hidden whitespace-nowrap border px-1 text-[11px] font-medium leading-4 md:px-1.5 md:text-xs ${tripBarClass(bar)}`}
                            >
                              {/* 🔴 min-w-0 이 없으면 flex 칸이 안 줄어 truncate 가 안 듣는다 */}
                              <span className="min-w-0 flex-1 truncate">{bar.text}</span>
                              {barRows > 1 && <span className="ml-1 shrink-0">{barRows}건</span>}
                            </span>
                          );
                        })}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/*
          🔴 **「출장이 없다」와 「못 물어봤다」가 같아 보이면 안 된다.** 저쪽이
          죽어도 휴가·공휴일은 그대로 그려지지만(그래서 달력이 멀쩡해 보인다),
          출장 칸만 조용히 비면 사람은 **없는 줄 알고 일정을 짠다.** 그래서 못
          가져온 날에는 한 줄이 선다. 글자는 lib/trips/feed.ts 가 쥔다 —
          「무엇이 안 보이는지」와 「무엇은 그대로인지」를 둘 다 적는다.
        */}
        {tripNotice && (
          <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {tripNotice}
          </p>
        )}
        <p className="mt-2 text-xs text-slate-500">날짜를 누르면 그날 휴가자를 자세히 볼 수 있습니다. 출장은 RF 이슈관리에서 가져옵니다.</p>
      </section>

      <aside className="space-y-4">
        {viewer.employee && (
          <Link
            href="/leave/new"
            className="block rounded-lg bg-slate-900 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-slate-700"
          >
            + 휴가 신청
          </Link>
        )}

        {/*
          🔴 `viewer.isApprover`(직급의 결재권)를 함께 묻지 않는다. 결재선에
          이름이 오른 사람은 직급에 결재권이 없어도 결재를 해야 한다.
          `pendingCount` 는 **내 단계만** 센다(data.ts 의 pendingCountFor).

          (2026-09-22: 머리말의 「결재함」 메뉴도 이제 같은 사람에게 보인다 —
          `canOpenApprovals`. 그래도 이 안내는 남긴다: 저쪽은 들어갈 길이고
          이쪽은 **몇 건 밀려 있는지**를 첫 화면에서 알려 주는 것이다.)
        */}
        {pendingCount > 0 && (
          <Link
            href="/approvals"
            className="block rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100"
          >
            결재할 휴가가 <strong>{pendingCount}건</strong> 있습니다 →
          </Link>
        )}

        {selected && (
          <section className="rounded-lg border border-sky-200 bg-white p-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-slate-800">{formatDay(selected)}</h2>
              <Link href={`/?ym=${ym}`} scroll={false} className="text-xs text-slate-400 hover:text-slate-700">
                닫기
              </Link>
            </div>
            {holidayName.get(selected) && (
              <p className="mt-1 text-xs text-red-600">{holidayName.get(selected)}</p>
            )}
            {kyosan.get(selected) && (
              <p className="mt-1 text-xs text-red-600">
                교산 휴무일: {kyosan.get(selected)!.ja} ({kyosan.get(selected)!.ko})
              </p>
            )}
            {selectedEntries.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">휴가자가 없습니다.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {selectedEntries.map((e) => (
                  <li key={e.requestId} className={e.pending ? "opacity-70" : ""}>
                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                      <span className="font-medium text-slate-900">{e.employeeName}</span>
                      <span className="text-xs text-slate-500">{e.rankName}</span>
                      <TypeChip type={e.leaveType} />
                      <StatusBadge status={e.pending ? "PENDING" : "APPROVED"} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatRange(e.startDate, e.endDate)} · {formatDays(e.days)}
                      {e.kind === "CHANGE" && " · 날짜 변경분"}
                    </p>
                    {/* 한 명씩 차례로 결재하므로 「결재 중」만으로는 누구 차례인지 알 수 없다 */}
                    {e.turnLabel && (
                      <p className="mt-0.5 text-xs text-amber-800">{e.turnLabel}</p>
                    )}
                    {e.reason && <p className="mt-0.5 text-xs text-slate-700">사유: {e.reason}</p>}
                  </li>
                ))}
              </ul>
            )}

            {/*
              🔴 출장이 **없을 때는 아무 말도 하지 않는다.** 위 「휴가자가
              없습니다」와 달리 이 목록은 못 가져왔을 수도 있어서(달력 아래 한
              줄이 그때 선다), 여기서 「출장이 없습니다」라고 적으면 못 물어본
              날에 **없다고 거짓말을 하게 된다.**

              🔵 묶지 않고 **줄마다 다 보여 준다** — 달력 칸의 딱지는 같은
              거래처·납품자를 하나로 묶지만(제품 한 대가 한 줄이다), 눌러서 보는
              자리는 L/N·S/N 이 줄마다 다른 바로 그 자리다.
            */}
            {selectedTrips.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <h3 className="text-xs font-semibold text-slate-500">출장 {selectedTrips.length}건</h3>
                <ul className="mt-2 space-y-3">
                  {selectedTrips.map((t, i) => (
                    // 🔵 id 는 저쪽이 붙이는 값이라 늘 있지만, 비어 있어도 줄이 겹치지 않게 한다
                    <li key={t.id || `${t.date}:${i}`}>
                      <div className="flex flex-wrap items-center gap-1.5 text-sm">
                        {/* 🔴 달력 딱지와 **같은 색 규칙**(기타 출장만 다른 색) — tripColor 한 곳이 정한다 */}
                        <span className={`rounded border px-1.5 py-0.5 text-xs ${tripColor(t.type)}`}>
                          {tripTypeLabel(t.type)}
                        </span>
                        {/* 🔴 기타 출장이면 「납품자」가 아니라 「출장자」다 */}
                        {t.deliverer && (
                          <span className="text-slate-900">
                            <span className="mr-1 text-xs text-slate-500">{delivererLabel(t.type)}</span>
                            {t.deliverer}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {tripPeriodLabel(t)} {formatRange(t.date, t.endDate || t.date)}
                      </p>
                      {/* 🔴 값이 있는 칸만 선다 — 빈 칸은 줄 자체가 없다(feed.ts) */}
                      {tripDetailLines(t).map((line) => (
                        <p key={line.label} className="mt-0.5 text-xs text-slate-700">
                          {line.label}: {line.value}
                        </p>
                      ))}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {balance && <BalanceCard balance={balance} />}
      </aside>
    </div>
  );
}

function Legend() {
  return (
    <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
      <span className={`rounded border px-1.5 py-0.5 ${TYPE_CHIP.ANNUAL}`}>연차</span>
      <span className={`rounded border px-1.5 py-0.5 ${TYPE_CHIP.AM_HALF}`}>반차</span>
      <span className={`rounded border px-1.5 py-0.5 ${TYPE_CHIP.SUMMER}`}>여름휴가</span>
      <span className={`rounded border px-1.5 py-0.5 ${TYPE_CHIP.HEALTH_CHECK}`}>건강검진</span>
      <span className={`rounded border px-1.5 py-0.5 ${TYPE_CHIP.CONDOLENCE}`}>경조사</span>
      {/*
        🔴 출장은 휴가가 아니다. 한 칸에 섞여 서므로 **색이 갈리는 것만으로는
        모자라** 여기에 이름을 세워 둔다 — 휴가 갈래가 쓰지 않는 색이고,
        고르는 까닭은 lib/trips/feed.ts 의 TRIP_CHIP 에 적혀 있다.

        🔴 **색이 둘이면 범례도 둘**이다(2026-12-02). 이름은 내주는 쪽 화면의
        말을 그대로 따른다 — 거기서도 RF·MB·Cable 은 「납품 출장」으로 세고
        (금주 요약줄의 「납품 출장일 n일」) 나머지가 「기타 출장」이다.
      */}
      <span className={`rounded border px-1.5 py-0.5 ${TRIP_CHIP}`}>납품 출장(RF 이슈관리)</span>
      <span className={`rounded border px-1.5 py-0.5 ${TRIP_OVERSEAS_CHIP}`}>기타 출장</span>
      <span className="animate-pulse rounded border border-dashed border-slate-300 bg-slate-100 px-1.5 py-0.5 text-slate-600">결재 대기</span>
      <span className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-red-600">빨간날 = 주말·공휴일</span>
      <span className="px-0.5">
        <span className="font-medium text-red-600">(교산 휴무일)</span> = 일본 법정 휴일
      </span>
    </div>
  );
}
