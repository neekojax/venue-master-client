import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";

import { t } from "@/locales";

// 加载插件
dayjs.extend(utc);
dayjs.extend(timezone);

type DateFormat = "YYYY-MM-DD HH:mm:ss" | "YYYY-MM-DD";
const SHANGHAI_TIMEZONE = "Asia/Shanghai";

/**
 * 将UTC时间转换为本地时间
 * @param utcTime UTC时间，可以是Day.js支持的任何类型
 * @param format 转换后的日期格式，默认为"YYYY-MM-DD HH:mm:ss"
 * @param withAbbr 是否包含时区缩写，默认为true
 * @param timeZone 指定时区，不传时，默认为浏览器的本地时区
 * @returns 转换后的本地时间字符串
 */
export function convertUTCToLocal(
  utcTime: dayjs.ConfigType,
  format: DateFormat = "YYYY-MM-DD HH:mm:ss",
  withAbbr = true,
  timeZone?: string,
) {
  // 将UTC时间转换为指定时区的时间，timeZone不传时，则默认为浏览器的本地时区，或者使用 dayjs.tz.guess()显式地传递时区
  // timeZone = timeZone || dayjs.tz.guess();
  const localTime = dayjs.utc(utcTime).tz(timeZone);

  // 如果不需要时区缩写，则直接返回格式化后的时间
  if (!withAbbr) {
    return localTime.format(format);
  }

  // 格式化时间并拼接时区缩写
  return `${localTime.format(format)} ${localTime.format("z")}`;
}

/**
 * 格式化日期
 * @param date 日期，可以是Day.js支持的任何类型
 * @param format 格式化字符串，默认为"YYYY-MM-DD HH:mm:ss"
 * @returns 格式化后的日期字符串
 */
export function dateFormat(date: dayjs.ConfigType, format: DateFormat = "YYYY-MM-DD HH:mm:ss") {
  return dayjs(date).format(format);
}

// 工具函数：传入两个时间字符串或 Date 对象
export function getTimeDifference(startTime: string, endTime: string) {
  console.log("startTime", startTime, "endTime", endTime);
  if (!startTime || !endTime) {
    return "---";
  }
  const start = new Date(startTime);
  const end = new Date(endTime);

  let diff = Math.max(0, end.getTime() - start.getTime()); // 毫秒

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  diff %= 1000 * 60 * 60 * 24;

  const hours = Math.floor(diff / (1000 * 60 * 60));
  diff %= 1000 * 60 * 60;

  const minutes = Math.floor(diff / (1000 * 60));
  diff %= 1000 * 60;
  if (days) {
    return (
      t("{{days}}天", { days: days }) +
      (hours ? hours + t("小时") : "") +
      (minutes ? minutes + t("分钟") : "")
    );
  } else if (hours) {
    return t("{{hours}}小时", { hours: hours }) + (minutes ? minutes + t("分钟") : "");
  } else if (minutes) {
    return t("{{minutes}}分钟", { minutes: minutes });
  }
  return "---";
}

export function getBuildTime() {
  // dayjs.extend(utc);
  // dayjs.extend(timezone);

  const buildTime = dayjs.tz(Date.now(), SHANGHAI_TIMEZONE).format("YYYY-MM-DD HH:mm:ss");

  return buildTime;
}

/** 当前业务日从北京时间 08:00 开始。 */
export function getCurrentBusinessDate(now: dayjs.ConfigType = dayjs()) {
  const beijingNow = dayjs(now).tz(SHANGHAI_TIMEZONE);
  return beijingNow.hour() < 8 ? beijingNow.subtract(1, "day") : beijingNow;
}

/**
 * 异常设备数统计日:
 * 北京时间 08:00 之前取前天，08:00 及之后取昨天。
 */
export function getAbnormalStatsDate(now: dayjs.ConfigType = dayjs()) {
  return getCurrentBusinessDate(now).subtract(1, "day");
}

/** 昨日异常数据每日北京时间 09:00 起开始拉取。 */
export function isYesterdayAbnormalCalculating(now: dayjs.ConfigType = dayjs()) {
  return dayjs(now).tz(SHANGHAI_TIMEZONE).hour() < 9;
}
