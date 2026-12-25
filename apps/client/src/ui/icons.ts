/**
 * The icon registry: every icon the interface uses, by a name of ours. Components take an `IconName`,
 * never a Lucide component, so the set stays small, consistent and easy to swap.
 */
import {
  Angry, Bug, TriangleAlert, CircleQuestionMark, FlaskConical, Frown, Heart, Laugh, Lightbulb, Meh, Send, Smile,
  ArrowLeftRight, BookOpen, Bomb, Bot, ChevronRight, LogOut, Map as MapIcon, RadioTower, EyeOff, BrickWall, Check, ChevronLeft, Copy, Crosshair, Eye, Footprints,
  Download, Gem, Ghost, KeyRound, Hand, Hourglass, MessageCircle, MessageCircleOff, Layers, Link2, Magnet, Menu, MessageSquareText, Moon, Music, Play, Radar,
  RotateCcw, Route, ScanEye, Settings, Share2, Shield, ShieldPlus, Shuffle, Sun, Swords, Trophy, User,
  Users, Volume2, VolumeX, X, Zap,
} from 'lucide-preact';
import type { LucideIcon } from 'lucide-preact';

export const ICONS = {
  // classes
  runner: Zap,
  scout: ScanEye,
  guard: Shield,
  // card kinds
  move: Footprints,
  core: Gem,
  squad: Users,
  sight: Eye,
  trick: Ghost,
  cover: BrickWall,
  attack: Crosshair,
  defend: ShieldPlus,
  trap: Bomb,
  pull: Magnet,
  // cards with their own picture
  swap: ArrowLeftRight,
  scan: Radar,
  // actions and navigation
  play: Play,
  wait: Hourglass,
  fight: Swords,
  friend: Link2,
  loadout: Layers,
  rules: BookOpen,
  profile: User,
  settings: Settings,
  menu: Menu,
  back: ChevronLeft,
  close: X,
  confirm: Check,
  copy: Copy,
  download: Download,
  key: KeyRound,
  alert: TriangleAlert,
  share: Share2,
  note: MessageSquareText,
  signal: MessageCircle,
  signalOff: MessageCircleOff,
  rematch: RotateCcw,
  random: Shuffle,
  rank: Trophy,
  tap: Hand,
  path: Route,
  day: Sun,
  night: Moon,
  sound: Volume2,
  soundOff: VolumeX,
  music: Music,
  hidden: EyeOff,
  bot: Bot,
  next: ChevronRight,
  leave: LogOut,
  map: MapIcon,
  waiting: RadioTower,
  // the site: beta and feedback
  beta: FlaskConical,
  send: Send,
  bug: Bug,
  idea: Lightbulb,
  confusing: CircleQuestionMark,
  praise: Heart,
  mood1: Angry,
  mood2: Frown,
  mood3: Meh,
  mood4: Smile,
  mood5: Laugh,
} as const satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;
