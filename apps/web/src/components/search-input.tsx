import { Input } from './ui/field';
import { cn } from '@/lib/cn';

interface Props {
  text: string;
  onText: (text: string) => void;
  placeholder: string;
  /** For screen readers, when the placeholder does not say what is searched. */
  label?: string;
  className?: string;
}

/** The search box above a list. `useTyped` waits until someone stops typing. */
export const SearchInput = ({ text, onText, placeholder, label, className }: Props) => (
  <Input
    type="search"
    value={text}
    maxLength={120}
    onChange={(event) => onText(event.target.value)}
    placeholder={placeholder}
    aria-label={label ?? placeholder}
    className={cn('max-w-100', className)}
  />
);
