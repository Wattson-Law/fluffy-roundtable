/**
 * 小屋的四个时段小剧场：清晨醒神、午后犯困、黄昏喝茶、深夜听雨。
 *
 * 全部是本地写好的台词，不调用模型，也不读网络。播放方把它们当作
 * `kind: "script"` / `via: "local"` 的普通气泡就好。
 */
import type { Speaker } from "@/types";
import type { PetSoundId } from "./pet-sound.ts";
import type { StickerId } from "./sticker-pack.ts";

export type DayPeriod = "morning" | "afternoon" | "dusk" | "late_night";

export type LivingLine = {
  speaker: Speaker;
  text: string;
  /** 可选贴纸；ID 必须来自 sticker-pack 的 24 枚目录。 */
  sticker?: StickerId;
  /** 可选拟音；没有声音设备时播放器会安静跳过。 */
  sound?: PetSoundId;
};

export type LivingDrama = {
  period: DayPeriod;
  title: string;
  kind: "script";
  via: "local";
  lines: LivingLine[];
};

export type WindowWhisper = LivingLine & {
  period: DayPeriod;
  kind: "script";
  via: "local";
};

const periods: readonly DayPeriod[] = ["morning", "afternoon", "dusk", "late_night"];

export const DAY_PERIODS: readonly DayPeriod[] = periods;

export function getDayPeriod(date: Date = new Date()): DayPeriod {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return "morning";
  if (hour >= 11 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "dusk";
  return "late_night";
}

export const PERIOD_LABELS: Record<DayPeriod, string> = {
  morning: "清晨",
  afternoon: "午后",
  dusk: "黄昏",
  late_night: "深夜",
};

const whispers: Record<DayPeriod, readonly LivingLine[]> = {
  morning: [
    { speaker: "purr_cat", text: "太阳先落在你的书角上了。", sticker: "nuonuo_wave", sound: "meow" },
    { speaker: "shiba", text: "早上好呀，今天也慢慢来。", sticker: "yaoyao_wave", sound: "bark" },
    { speaker: "owl", text: "早上的句子，读起来格外清楚。", sticker: "yuangu_listen", sound: "coo" },
  ],
  afternoon: [
    { speaker: "purr_cat", text: "要不要把肩膀放松一点点？", sticker: "nuonuo_listen", sound: "purr" },
    { speaker: "shiba", text: "坐久了，尾巴都麻了吧。", sticker: "yaoyao_curious", sound: "bark" },
    { speaker: "owl", text: "这一页，不着急翻完。", sticker: "yuangu_listen", sound: "coo" },
  ],
  dusk: [
    { speaker: "purr_cat", text: "天在变软，字也在变软。", sticker: "nuonuo_sleepy", sound: "purr" },
    { speaker: "shiba", text: "闻到晚饭的味道了吗？", sticker: "yaoyao_curious", sound: "bark" },
    { speaker: "owl", text: "傍晚适合读慢一点的句子。", sticker: "yuangu_wave", sound: "coo" },
  ],
  late_night: [
    { speaker: "purr_cat", text: "灯暗一点，眼睛会舒服些。", sticker: "nuonuo_sleepy", sound: "purr" },
    { speaker: "shiba", text: "我趴这儿，不吵你。", sticker: "yaoyao_sleepy", sound: "purr" },
    { speaker: "owl", text: "夜里的问题，明天再答也行。", sticker: "yuangu_sleepy", sound: "coo" },
  ],
};

const dramas: Record<DayPeriod, readonly LivingDrama[]> = {
  morning: [
    {
      period: "morning",
      title: "谁先占住晒暖的窗台",
      kind: "script",
      via: "local",
      lines: [
        { speaker: "shiba", text: "天亮啦！窗台先被太阳晒暖了，谁先醒谁先占。", sticker: "yaoyao_wave", sound: "bark" },
        { speaker: "purr_cat", text: "再让我团五分钟……就五分钟。", sticker: "nuonuo_sleepy", sound: "purr" },
        { speaker: "owl", text: "我核对过日历：今天没有必须完美的事。", sticker: "yuangu_listen", sound: "coo" },
        { speaker: "kanshan", text: "茶已经沏上了。先喝一口，再慢慢开始。", sticker: "kanshan_offer", sound: "tea" },
      ],
    },
    {
      period: "morning",
      title: "早上的味道",
      kind: "script",
      via: "local",
      lines: [
        { speaker: "purr_cat", text: "窗缝里有早上的味道，像刚晒过的被子。", sticker: "nuonuo_wave", sound: "meow" },
        { speaker: "owl", text: "楼下那只鸟比我起得还早，咕。", sticker: "yuangu_wave", sound: "coo" },
        { speaker: "shiba", text: "那就一起伸个懒腰，开工！", sticker: "yaoyao_cheer", sound: "bark" },
        { speaker: "kanshan", text: "先喝口水。今天只挑一件要紧的事就好。", sticker: "kanshan_offer", sound: "tea" },
      ],
    },
  ],
  afternoon: [
    {
      period: "afternoon",
      title: "这一页盯了你十分钟",
      kind: "script",
      via: "local",
      lines: [
        { speaker: "owl", text: "这一页你盯了十分钟，我猜它也在盯你。", sticker: "yuangu_curious", sound: "coo" },
        { speaker: "purr_cat", text: "要不要把书扣在脸上睡一会儿？我守着。", sticker: "nuonuo_offer", sound: "sticker_plop" },
        { speaker: "shiba", text: "不行不行，睡醒了会脖子酸；先站起来走两步。", sticker: "yaoyao_listen", sound: "bark" },
        { speaker: "kanshan", text: "都先歇十分钟。茶凉了我再添。", sticker: "kanshan_listen", sound: "tea" },
      ],
    },
    {
      period: "afternoon",
      title: "困意不是偷懒",
      kind: "script",
      via: "local",
      lines: [
        { speaker: "shiba", text: "你已经翻了三篇了，尾巴都替你酸。", sticker: "yaoyao_sleepy", sound: "purr" },
        { speaker: "purr_cat", text: "我趴在桌角，不吵你。", sticker: "nuonuo_sleepy", sound: "purr" },
        { speaker: "owl", text: "困意不是偷懒，是身体在小声报时。", sticker: "yuangu_listen", sound: "coo" },
        { speaker: "kanshan", text: "那就眯一会儿。书不会跑，我们也不跑。", sticker: "kanshan_offer", sound: "tea" },
      ],
    },
  ],
  dusk: [
    {
      period: "dusk",
      title: "水开了",
      kind: "script",
      via: "local",
      lines: [
        { speaker: "kanshan", text: "水开了。今天最后一缕光落在杯沿上。", sticker: "kanshan_offer", sound: "tea" },
        { speaker: "purr_cat", text: "我要坐在最暖的那块光里。", sticker: "nuonuo_wave", sound: "meow" },
        { speaker: "owl", text: "傍晚读到的句子，常常比中午的更软。", sticker: "yuangu_listen", sound: "coo" },
        { speaker: "shiba", text: "那我把毯子叼过来，谁都不许客气。", sticker: "yaoyao_offer", sound: "sticker_plop" },
      ],
    },
    {
      period: "dusk",
      title: "风把衣角吹得啪啪响",
      kind: "script",
      via: "local",
      lines: [
        { speaker: "shiba", text: "窗外有人收衣服，风把衣角吹得啪啪响。", sticker: "yaoyao_curious", sound: "bark" },
        { speaker: "kanshan", text: "天色慢下来了，我们也慢一点。", sticker: "kanshan_listen", sound: "page" },
        { speaker: "purr_cat", text: "茶香混着晚饭的味道，今天算圆满了。", sticker: "nuonuo_cheer", sound: "meow" },
        { speaker: "owl", text: "“圆满”这个词先记下，等会儿再核对。", sticker: "yuangu_curious", sound: "coo" },
      ],
    },
  ],
  late_night: [
    {
      period: "late_night",
      title: "雨点像有人在翻书",
      kind: "script",
      via: "local",
      lines: [
        { speaker: "owl", text: "雨点敲在窗上，像有人在很小声地翻书。", sticker: "yuangu_listen", sound: "coo" },
        { speaker: "purr_cat", text: "这种声音，最适合把灯调暗一点。", sticker: "nuonuo_sleepy", sound: "purr" },
        { speaker: "shiba", text: "我把爪子收好，不弄出声。", sticker: "yaoyao_sleepy", sound: "purr" },
        { speaker: "kanshan", text: "今晚不用聊出结果。雨停之前，坐一会儿就好。", sticker: "kanshan_listen", sound: "page" },
      ],
    },
    {
      period: "late_night",
      title: "夜里不跟自己较劲",
      kind: "script",
      via: "local",
      lines: [
        { speaker: "kanshan", text: "外面下雨了。窗沿是干的，你放心。", sticker: "kanshan_offer", sound: "tea" },
        { speaker: "purr_cat", text: "心里还有一句没说完，就轻轻放在这儿。", sticker: "nuonuo_listen", sound: "purr" },
        { speaker: "owl", text: "明天再核对也不迟，夜里不适合跟自己较劲。", sticker: "yuangu_listen", sound: "coo" },
        { speaker: "shiba", text: "我守着你。困了就睡，不用打招呼。", sticker: "yaoyao_sleepy", sound: "purr" },
      ],
    },
  ],
};

function fingerprint(text: string): number {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = (hash * 33 + text.charCodeAt(i)) >>> 0;
  return hash;
}

/** 窗沿的一句悄悄话：同一个时段 + 同一篇文章，始终拿到同一句，不闪不跳。 */
export function pickWindowWhisper(period: DayPeriod, articleTag = ""): WindowWhisper {
  const pool = whispers[period] ?? whispers.morning;
  const seed = fingerprint(`${period}:${articleTag}`);
  return {
    ...pool[seed % pool.length],
    period,
    kind: "script",
    via: "local",
  };
}

/** 四只伙伴的整段小剧场；index 用来换一个版本，不会越界。 */
export function pickLivingDrama(period: DayPeriod, index = 0): LivingDrama {
  const pool = dramas[period] ?? dramas.morning;
  const at = ((Math.trunc(index) % pool.length) + pool.length) % pool.length;
  return pool[at];
}