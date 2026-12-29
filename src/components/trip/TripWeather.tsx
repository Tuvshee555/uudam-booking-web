"use client";

import { useEffect, useRef } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Luggage, Route, Umbrella } from "lucide-react";

import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  roundTemp,
  shortDate,
  weatherIcon,
  weatherLabel,
  weatherMood,
  weekdayShort,
  type TripWeatherDay,
  type TripWeatherReport,
} from "@/lib/weather";

/** The trip's weather for one departure — shared by the section and the section nav. */
export function useTripWeather(tripKey: string | undefined, date?: string | null) {
  return useQuery<TripWeatherReport>({
    queryKey: ["trip-weather", tripKey, date ?? null],
    queryFn: async () =>
      (await api.get<TripWeatherReport>("/weather", { params: { trip: tripKey, ...(date ? { date } : {}) } })).data,
    enabled: Boolean(tripKey),
    staleTime: 10 * 60_000,
    retry: 1,
    placeholderData: keepPreviousData,
  });
}

function WeatherIcon({ code, className }: { code: string; className?: string }) {
  return (
    // Animated SVGs (SMIL); an <img> keeps each icon's internal ids isolated.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={weatherIcon(code)} alt={weatherLabel(code)} className={cn("shrink-0 select-none", className)} draggable={false} />
  );
}

/** The sky the panel is painted with. Every stop keeps white text above 4.5:1. */
const SKY: Record<ReturnType<typeof weatherMood>, string> = {
  sun: "linear-gradient(165deg, #0a3f73 0%, #1668ab 62%, #1f72b5 100%)",
  cloud: "linear-gradient(165deg, #22384c 0%, #3f5a72 62%, #4a657c 100%)",
  rain: "linear-gradient(165deg, #16293b 0%, #2f4a61 62%, #3b566d 100%)",
  snow: "linear-gradient(165deg, #21405f 0%, #3f6385 62%, #4a6d8f 100%)",
  night: "linear-gradient(165deg, #0b1c30 0%, #1f3a58 100%)",
};

/** Warm to cold, the colour of a day's bar. */
function heat(temp: number): string {
  if (temp >= 28) return "#ff9a3d";
  if (temp >= 20) return "#ffc74a";
  if (temp >= 12) return "#f3e08a";
  if (temp >= 3) return "#a9dfe8";
  if (temp >= -8) return "#9cc9f5";
  return "#d5e4ff";
}

const known = (day: TripWeatherDay): day is TripWeatherDay & { hi: number; lo: number } => day.hi !== null && day.lo !== null;
const isWet = (day: TripWeatherDay) => day.source === "typical" ? (day.rainChance ?? 0) >= 30 : (day.precipMm ?? 0) >= 1;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const degrees = (value: number) => `${roundTemp(value)}°`.replace("-", "−");

/** One column a day on one temperature scale, so a colder city or night is seen before it is read. */
function DayChart({ report }: { report: TripWeatherReport }) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => { if (strip.current) strip.current.scrollLeft = 0; }, [report.departure]);
  const { days } = report;
  const warmest = Math.max(...days.filter(known).map((day) => day.hi));
  const coldest = Math.min(...days.filter(known).map((day) => day.lo));
  const span = Math.max(warmest - coldest, 6);
  const HEIGHT = 84;
  // The days spent in one city, side by side under its name.
  const stays = days.reduce<Array<{ place: number | null; from: number; count: number }>>((all, day, index) => {
    const last = all[all.length - 1];
    if (last && last.place === day.place) last.count += 1;
    else all.push({ place: day.place, from: index, count: 1 });
    return all;
  }, []);

  return (
    <div ref={strip} tabIndex={0} role="group" aria-label="Өдөр тутмын цаг агаар" className="no-scrollbar -mx-5 overflow-x-auto px-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold sm:-mx-7 sm:px-7">
      <div className="grid gap-x-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(60px, 1fr))` }}>
        {stays.map((stay) => (
          <p key={stay.from} style={{ gridColumn: `${stay.from + 1} / span ${stay.count}` }} className={cn("mb-3 min-w-0 border-b-2 pb-1.5 text-[13.5px] font-semibold", stay.place === null ? "border-white/25" : "border-gold")}>
            <span className="sticky left-0 block truncate">{stay.place === null ? "Замд" : report.places[stay.place]?.name}</span>
          </p>
        ))}
        {days.map((day) => (
          <div key={day.date} data-date={day.date} className="flex flex-col items-center text-center" title={day.symbol ? weatherLabel(day.symbol) : undefined}>
            <p className="text-[13px] font-semibold">{day.day}-р өдөр</p>
            <p className="text-[12px] tabular-nums text-white/85">{weekdayShort(day.date)} {shortDate(day.date)}</p>
            {known(day) && day.symbol ? (
              <>
                <WeatherIcon code={day.symbol} className="h-14 w-14" />
                <div className="relative w-full" style={{ height: HEIGHT + 46 }}>
                  <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: ((warmest - day.hi) / span) * HEIGHT }}>
                    <span className="text-[16px] font-bold leading-5 tabular-nums">{degrees(day.hi)}</span>
                    <span className="my-0.5 w-2 rounded-full" style={{ height: Math.max(((day.hi - day.lo) / span) * HEIGHT, 8), background: `linear-gradient(${heat(day.hi)}, ${heat(day.lo)})` }} aria-hidden="true" />
                    <span className="text-[14px] leading-5 tabular-nums text-white/90">{degrees(day.lo)}</span>
                  </div>
                </div>
                {days.some(isWet) && <p className="mt-1 flex h-5 items-center gap-1 text-[12px] tabular-nums">
                  {isWet(day) && <><Umbrella className="h-3.5 w-3.5" aria-label="Бороо" />{day.source === "typical" ? `${day.rainChance}%` : `${Math.round(day.precipMm ?? 0)} мм`}</>}
                </p>}
              </>
            ) : <Route className="mt-8 h-6 w-6 text-white/70" aria-hidden="true" />}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Weather for the traveller's own trip days, in the city they are in each day: the real forecast where one exists
 * (about 9 days ahead), otherwise that date's long-term normal, always said so, never passed off as a forecast.
 */
export default function TripWeather({ report }: { report: TripWeatherReport }) {
  const days = report.days.filter(known);
  if (!days.length) return null;
  const hi = mean(days.map((day) => day.hi));
  const lo = mean(days.map((day) => day.lo));
  const typical = days.every((day) => day.source === "typical");
  const mixed = !typical && days.some((day) => day.source === "typical");
  // The sky most of the days have.
  const symbols = days.flatMap((day) => day.symbol ? [day.symbol] : []);
  const symbol = symbols.sort((a, b) => symbols.filter((item) => item === b).length - symbols.filter((item) => item === a).length)[0] ?? "fair_day";
  const wet = days.filter(isWet).length;
  // Some cloud on a dry day is still a bright day.
  const sky = SKY[symbol.startsWith("partlycloudy") ? "sun" : weatherMood(symbol)];
  const warmer = report.home ? Math.round(hi - report.home.hi) : 0;

  return (
    <div>
      <div className="overflow-hidden rounded-2xl p-5 text-white sm:p-7" style={{ background: sky }}>
        <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
          <div className="flex items-center gap-3">
            <WeatherIcon code={symbol} className="-my-3 -ml-3 h-28 w-28 sm:h-32 sm:w-32" />
            <div>
              <p className="flex items-baseline gap-2"><span className="numeral text-[4rem] leading-none">{degrees(hi)}</span><span className="text-[17px] text-white/90">шөнөдөө {degrees(lo)}</span></p>
              <p className="mt-1.5 text-[15px] font-semibold">{weatherLabel(symbol)}</p>
            </div>
          </div>
          <div className="space-y-1.5 text-[14.5px]">
            {report.departure && <p className="font-semibold">{shortDate(report.days[0].date)} – {shortDate(report.days[report.days.length - 1].date)}</p>}
            <p>{wet === 0 ? "Бороо бараг орохгүй" : `${days.length} өдрийн ${wet}-д нь бороо орж магадгүй`}</p>
            {report.home && Math.abs(warmer) >= 5 && (
              <p>Өнөөдөр Улаанбаатарт {degrees(report.home.hi)}, тэнд <b className="font-semibold text-gold">{Math.abs(warmer)}° {warmer > 0 ? "дулаан" : "хүйтэн"}</b></p>
            )}
          </div>
        </div>
        <div className="mt-6"><DayChart report={report} /></div>
        <p className="mt-3 text-[13px] leading-relaxed text-white/90">
          {typical ? "Энэ өдрүүдийн олон жилийн дундаж." : mixed ? "Эхний өдрүүд бодит урьдчилсан мэдээ, цаашдынх нь олон жилийн дундаж." : "Бодит урьдчилсан мэдээ."}
          {report.forecastFrom && ` Бодит мэдээ ${shortDate(report.forecastFrom)}-нд энд гарна.`}
        </p>
      </div>

      <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-foreground">
        {report.packing && (
          <p className="flex gap-3"><Luggage className="mt-0.5 h-5 w-5 shrink-0 text-gold-text" aria-hidden="true" /><span><b className="font-semibold">Авч явах хувцас: </b>{report.packing}.</span></p>
        )}
        {report.mode === "current" && report.now.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <p className="font-semibold">Яг өнөөдөр тэнд:</p>
            {report.now.map((entry) => (
              <p key={entry.place} className="flex items-center gap-1.5">
                <WeatherIcon code={entry.days[0].symbol} className="h-9 w-9" />
                {report.places[entry.place]?.name} <b className="font-semibold tabular-nums">{degrees(entry.days[0].hi)}</b>
              </p>
            ))}
          </div>
        )}
      </div>

      <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground">
        Мэдээ: <a href="https://www.yr.no" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">MET Norway (yr.no)</a>, CC BY 4.0. Дундаж: <a href="https://power.larc.nasa.gov" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">NASA POWER</a>.
      </p>
    </div>
  );
}
