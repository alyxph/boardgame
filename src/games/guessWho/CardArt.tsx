import { CharacterPortrait } from './CharacterPortrait';
import { FoodIllustration } from './FoodIllustration';
import { NumberIllustration } from './NumberIllustration';
import type { GWBoardItem } from './types';

interface CardArtProps {
  item: GWBoardItem;
  className?: string;
}

export function CardArt({ item, className = '' }: CardArtProps) {
  if (item.theme === 'food' && item.food) {
    return <FoodIllustration food={item.food} className={className} />;
  }
  if (item.theme === 'number' && item.numberItem) {
    return <NumberIllustration item={item.numberItem} className={className} />;
  }
  if (item.character) {
    return <CharacterPortrait character={item.character} className={className} />;
  }
  return null;
}
