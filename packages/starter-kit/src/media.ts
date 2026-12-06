/**
 * `@lexion-rte/starter-kit/media`: embedded video from allowed hosts and audio players, in
 * an entry of their own.
 */
export {
  Audio,
  Video,
  defaultVideoProviders,
  getVideoEmbedUrl,
  vimeoProvider,
  youtubeProvider
} from "./extensions/media.js";
export type { AudioOptions, VideoOptions, VideoProvider } from "./extensions/media.js";
