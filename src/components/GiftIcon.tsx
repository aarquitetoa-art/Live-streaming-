import {
  Crown,
  Gem,
  Globe,
  Heart,
  Mic,
  Music,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { GiftIconKey } from '../shared/catalog.ts';

interface GiftIconProps {
  icon: GiftIconKey;
  color: string;
  className?: string;
}

export function GiftIcon({ icon, color, className = 'w-5 h-5' }: GiftIconProps) {
  const style = { color };
  switch (icon) {
    case 'sparkles':
      return <Sparkles className={className} style={style} />;
    case 'heart':
      return <Heart className={className} style={style} />;
    case 'music':
      return <Music className={className} style={style} />;
    case 'mic':
      return <Mic className={className} style={style} />;
    case 'gem':
      return <Gem className={className} style={style} />;
    case 'crown':
      return <Crown className={className} style={style} />;
    case 'trophy':
      return <Trophy className={className} style={style} />;
    case 'globe':
    default:
      return <Globe className={className} style={style} />;
  }
}
