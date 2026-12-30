import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Ban,
  Command,
  Disc,
  ExternalLink,
  Layers,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Type,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { Action } from "../types/ipc";

interface ActionIconProps {
  action: Action;
  className?: string;
}

export function ActionIcon({ action, className = "h-4 w-4" }: ActionIconProps) {
  switch (action.type) {
    case "None":
      return <Ban className={className} />;
    case "Shortcut":
      return <Command className={className} />;
    case "Media":
      switch (action.command) {
        case "VolumeDown":
          return <Volume1 className={className} />;
        case "VolumeUp":
          return <Volume2 className={className} />;
        case "Mute":
          return <VolumeX className={className} />;
        case "Previous":
          return <SkipBack className={className} />;
        case "Next":
          return <SkipForward className={className} />;
        case "PlayPause":
          return <Play className={className} />;
        case "Stop":
          return <Square className={className} />;
      }
      return <Volume2 className={className} />;
    case "Scroll":
      switch (action.direction) {
        case "Up":
          return <ArrowUp className={className} />;
        case "Down":
          return <ArrowDown className={className} />;
        case "Left":
          return <ArrowLeft className={className} />;
        case "Right":
          return <ArrowRight className={className} />;
      }
      return <ArrowDown className={className} />;
    case "OpenTarget":
      return <ExternalLink className={className} />;
    case "TypeText":
      return <Type className={className} />;
    case "SwitchProfile":
      return <Layers className={className} />;
    case "TogglePopWheel":
      return <Disc className={className} />;
  }
}
