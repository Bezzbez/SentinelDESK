import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { answer, hold } from '@/lib/motion';
import { AvatarStack } from './avatar-stack';
import { HoldButton } from './hold-button';
import { ActionButton } from './ui/action-button';
import { Toggle } from './ui/toggle';

/** jsdom has no animations. This one only knows the time, like the real one. */
class Clock {
  currentTime: number | null = 0;
  playbackRate = 1;
  onfinish: (() => void) | null = null;
  running = false;
  play() {
    this.running = true;
  }
  cancel() {
    this.running = false;
    this.currentTime = null;
  }
  pass(time: number) {
    if (!this.running) return;
    const at = (this.currentTime ?? 0) + time * this.playbackRate;
    this.currentTime = Math.max(0, Math.min(hold.time, at));
    if (at < hold.time && at > 0) return;
    this.running = false;
    this.onfinish?.();
  }
}
let clock: Clock;
beforeEach(() => {
  clock = new Clock();
  Element.prototype.animate = () => clock as unknown as Animation;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(Element.prototype, 'animate');
});
const button = () => screen.getByRole('button');

it('acts once a button was held until it is full, and only once', () => {
  const onHeld = vi.fn();
  const { rerender } = render(
    <HoldButton busy={false} onHeld={onHeld}>
      Leave
    </HoldButton>,
  );
  fireEvent.pointerDown(button(), { button: 0 });
  clock.pass(hold.time - 1);
  expect(onHeld).not.toHaveBeenCalled();
  clock.pass(1);
  expect(onHeld).toHaveBeenCalledTimes(1);
  fireEvent.pointerUp(button());
  fireEvent.click(button(), { detail: 1 });
  fireEvent.pointerDown(button(), { button: 0 });
  clock.pass(hold.time);
  expect(onHeld).toHaveBeenCalledTimes(1);

  // The server refused it: the button empties, and can be held again.
  const now = (busy: boolean) =>
    rerender(
      <HoldButton busy={busy} onHeld={onHeld}>
        Leave
      </HoldButton>,
    );
  now(true);
  expect(button().getAttribute('aria-disabled')).toBe('true');
  now(false);
  expect(clock.playbackRate).toBeLessThan(0);
  clock.pass(hold.time);
  fireEvent.pointerDown(button(), { button: 0 });
  clock.pass(hold.time);
  expect(onHeld).toHaveBeenCalledTimes(2);
});

it.each([
  ['let go', () => fireEvent.pointerUp(button())],
  ['left', () => fireEvent.pointerLeave(button())],
  ['taken over by the browser', () => fireEvent.pointerCancel(button())],
])('goes back from where it is when it is %s early', (_, stop) => {
  const onHeld = vi.fn();
  render(
    <HoldButton busy={false} onHeld={onHeld}>
      Leave
    </HoldButton>,
  );
  fireEvent.pointerDown(button(), { button: 0 });
  clock.pass(600);
  stop();
  clock.pass(100);
  expect(clock.currentTime).toBe(600 - 100 * hold.backwards);
  // Pressed again on its way back: it goes on from there.
  fireEvent.pointerDown(button(), { button: 0 });
  clock.pass(100);
  expect(clock.currentTime).toBe(400);
  stop();
  clock.pass(hold.time);
  fireEvent.click(button(), { detail: 1 });
  expect(onHeld).not.toHaveBeenCalled();
  expect(button().textContent).not.toContain('Press again');
});

it.each([' ', 'Enter'])('can be held with the key "%s", also when it repeats', (key) => {
  const onHeld = vi.fn();
  render(
    <HoldButton busy={false} onHeld={onHeld}>
      Leave
    </HoldButton>,
  );
  fireEvent.keyDown(button(), { key });
  clock.pass(500);
  fireEvent.keyUp(button(), { key });
  clock.pass(hold.time);
  expect(onHeld).not.toHaveBeenCalled();
  fireEvent.keyDown(button(), { key });
  for (let i = 0; i < 9; i++) fireEvent.keyDown(button(), { key, repeat: true });
  clock.pass(hold.time);
  expect(onHeld).toHaveBeenCalledTimes(1);
});

it('asks for a second press from people who can not hold, and forgets the first one', () => {
  const onHeld = vi.fn();
  render(
    <HoldButton busy={false} onHeld={onHeld}>
      Leave
    </HoldButton>,
  );
  fireEvent.click(button());
  screen.getByRole('button', { name: 'Press again: Leave' });
  fireEvent.blur(button());
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
  expect(onHeld).not.toHaveBeenCalled();
  fireEvent.click(button());
  expect(onHeld).toHaveBeenCalledTimes(1);
});

it('shows a check only after an answer that was not a refusal', () => {
  vi.useFakeTimers();
  const onClick = vi.fn();
  const show = (busy: boolean, failed: boolean, progress?: number) => (
    <ActionButton busy={busy} failed={failed} progress={progress} onClick={onClick}>
      Save
    </ActionButton>
  );
  const { rerender } = render(show(false, false));
  expect(screen.queryByText('Saved')).toBeNull();
  rerender(show(true, false, 0.4));
  fireEvent.click(button());
  fireEvent.click(button());
  expect(onClick).not.toHaveBeenCalled();
  expect(screen.queryByText('Saved')).toBeNull();
  // It is called the same all the time.
  screen.getByRole('button', { name: 'Save' });
  rerender(show(false, true));
  expect(screen.queryByText('Saved')).toBeNull();

  rerender(show(true, false));
  rerender(show(false, false));
  // A quick answer: the bar stays a moment, and nothing can be sent twice meanwhile.
  expect(screen.queryByText('Saved')).toBeNull();
  fireEvent.click(button());
  expect(onClick).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(answer.working));
  screen.getByText('Saved');
  act(() => vi.advanceTimersByTime(answer.done));
  expect(screen.queryByText('Saved')).toBeNull();
  fireEvent.click(button());
  expect(onClick).toHaveBeenCalledTimes(1);
});

it('is a switch that waits while its change is on the way', () => {
  const onChange = vi.fn();
  const show = (on: boolean, busy = false) => (
    <Toggle on={on} busy={busy} onChange={onChange} about="More words">
      Light colors
    </Toggle>
  );
  const { rerender } = render(show(false));
  const toggle = screen.getByRole('switch', { name: /^Light colors/ });
  expect(toggle.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(toggle);
  expect(onChange).toHaveBeenLastCalledWith(true, toggle);
  rerender(show(true, true));
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  fireEvent.click(toggle);
  expect(onChange).toHaveBeenCalledTimes(1);
});

it('names everyone in a row of faces, also those behind the number', () => {
  const people = ['Mara', 'Jun', 'Ines', 'Leo', 'Priya', 'Tomas'].map((name) => ({
    id: name,
    name,
  }));
  render(<AvatarStack people={people} label="Taking part" />);
  screen.getByRole('img', { name: 'Taking part: Mara, Jun, Ines, Leo, Priya, Tomas' });
  screen.getByText('+2');
});
