// Runtime imports of the approved artwork: originals stay at their archived paths.
import roundTable from "../../assets/cabin-v2/round-table-watercolor.webp";
import wake0 from "../../docs/visual-target-v6.1/source/assets/桌宠/wake0.webp";
import wake1 from "../../docs/visual-target-v6.1/source/assets/桌宠/wake1.webp";
import wake2 from "../../docs/visual-target-v6.1/source/assets/桌宠/wake2.webp";
import wake3 from "../../docs/visual-target-v6.1/source/assets/桌宠/wake3.webp";
import wake4 from "../../docs/visual-target-v6.1/source/assets/桌宠/wake4.webp";
import wake5 from "../../docs/visual-target-v6.1/source/assets/桌宠/wake5.webp";
import wake6 from "../../docs/visual-target-v6.1/source/assets/桌宠/wake6.webp";
import room from "../../docs/visual-target-v6.1/source/assets/小屋/room.webp";
import shell from "../../docs/visual-target-v6.1/source/assets/小屋/blank.webp";
import table from "../../docs/visual-target-v6.1/source/assets/小屋/table.webp";
import rail from "../../docs/visual-target-v6.1/source/assets/小屋/rail.webp";
import clouds from "../../docs/visual-target-v6.1/source/assets/小屋/atmos.webp";
import ink0 from "../../docs/visual-target-v6.1/source/assets/桌宠/ink0.webp";
import ink1 from "../../docs/visual-target-v6.1/source/assets/桌宠/ink1.webp";
import ink2 from "../../docs/visual-target-v6.1/source/assets/桌宠/ink2.webp";
import ink3 from "../../docs/visual-target-v6.1/source/assets/桌宠/ink3.webp";
import ink4 from "../../docs/visual-target-v6.1/source/assets/桌宠/ink4.webp";
import ink5 from "../../docs/visual-target-v6.1/source/assets/桌宠/ink5.webp";
import catRest from "../../docs/visual-target-v6.1/source/assets/对话/cat0.webp";
import owlRest from "../../docs/visual-target-v6.1/source/assets/对话/owl0.webp";
import dogRest from "../../docs/visual-target-v6.1/source/assets/对话/dog0.webp";
import foxRest from "../../docs/visual-target-v6.1/source/assets/对话/fox0.webp";
import cat from "../../docs/visual-target-v6.1/source/assets/对话/cat1.webp";
import owl from "../../docs/visual-target-v6.1/source/assets/对话/owl1.webp";
import dog from "../../docs/visual-target-v6.1/source/assets/对话/dog1.webp";
import fox from "../../docs/visual-target-v6.1/source/assets/对话/fox1.webp";
import reading from "../../assets/action-poses/v1/poses/liukanshan-reading.png";
import sleeping from "../../assets/action-poses/v1/poses/ginger-cat-sleeping.png";
import thinking from "../../assets/action-poses/v1/poses/owl-thinking.png";
import laughing from "../../assets/action-poses/v1/poses/shiba-laughing.png";
import looking from "../../assets/action-poses/v1/poses/liukanshan-magnifier.png";
import { publicExhibit } from "./public-exhibit";
import { getSticker, type StickerId } from "./sticker-pack";
const companionBase = `${publicExhibit ? "." : ""}/companions`;
export const stickerArt = (id: StickerId) =>
  `${companionBase}/${getSticker(id)?.assetFile ?? `stickers/${id}.webp`}`;
export const art = {
  nuonuoWakeSheet: `${companionBase}/nuonuo-wake-sheet.webp`,
  arrival: `${companionBase}/cabin-arrival.mp4`,
  arrivalPoster: `${companionBase}/cabin-arrival-poster.webp`,
  afternoon: `${companionBase}/afternoon-cabin-stage.webp`,
  emptyStage: `${companionBase}/cabin-empty-stage.webp`,
  tableFront: `${companionBase}/cabin-table-front.webp`,
  gaze: {
    kanshan: `${companionBase}/seat-kanshan-gaze.webp`,
    purr_cat: `${companionBase}/seat-nuonuo-gaze.webp`,
    owl: `${companionBase}/seat-yuangu-gaze.webp`,
    shiba: `${companionBase}/seat-yaoyao-gaze.webp`,
  },
  rainy: `${companionBase}/rainy-night-stage.webp`,
  room: room.src,
  shell: shell.src,
  table: table.src,
  roundTable: roundTable.src,
  wake: [wake0, wake1, wake2, wake3, wake4, wake5, wake6].map((i) => i.src),
  rail: rail.src,
  clouds: clouds.src,
  reading: reading.src,
  sleeping: sleeping.src,
  ink: [ink0, ink1, ink2, ink3, ink4, ink5].map((i) => i.src),
  resting: { purr_cat: catRest.src, owl: owlRest.src, shiba: dogRest.src, kanshan: foxRest.src },
  portrait: { purr_cat: cat.src, owl: owl.src, shiba: dog.src, kanshan: fox.src },
  actions: { purr_cat: sleeping.src, owl: thinking.src, shiba: laughing.src, kanshan: looking.src },
};
