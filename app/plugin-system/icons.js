import {
  AlignLeft, ArrowLeftRight, ArrowUp, BellRing, Bookmark, CalendarX, CaseSensitive,
  Clock, Columns3, Copy, Database, ExternalLink, Eye, FileCode2, FileDown, FileJson,
  Filter, Gauge, Hash, History, Image, ImageOff, ImagePlus, Keyboard, KeySquare,
  Layers, Link2Off, ListOrdered, ListTree, Maximize2, Megaphone, Printer, Puzzle,
  Quote, Route, ScanSearch, Share2, ShieldCheck, Stethoscope, Wrench,
} from 'lucide-vue-next';

/**
 * 插件图标表。
 *
 * 后端目录里存的是图标**名字**（字符串），因为目录是纯数据、不该引入 JSX。
 * 名字到组件的映射只能在前端做，所以这里是一份显式的表。
 *
 * 目录里新增了一个这里没有的图标名不会报错，会退回 Puzzle —— 但那样所有新插件
 * 图标都一样，很难看，所以改目录时记得同步这里。名字拼错同理。
 */
const ICONS = {
  AlignLeft,
  ArrowLeftRight,
  ArrowUp,
  BellRing,
  Bookmark,
  CalendarX,
  CaseSensitive,
  Clock,
  Columns3,
  Copy,
  Database,
  ExternalLink,
  Eye,
  FileCode2,
  FileDown,
  FileJson,
  Filter,
  Gauge,
  Hash,
  History,
  Image,
  ImageOff,
  ImagePlus,
  Keyboard,
  KeySquare,
  Layers,
  Link2Off,
  ListOrdered,
  ListTree,
  Maximize2,
  Megaphone,
  Printer,
  Quote,
  Route,
  ScanSearch,
  Share2,
  ShieldCheck,
  Stethoscope,
  Wrench,
};

/** 按名字取图标组件，取不到时返回一个中性图标。 */
export function pluginIcon(name) {
  return ICONS[name] || Puzzle;
}
