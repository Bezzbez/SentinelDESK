import { afterEach, expect, test, vi } from 'vitest';
import {
  draftAt,
  draftPlace,
  draftsBelongTo,
  dropDraft,
  forgetDrafts,
  hasDrafts,
  keepDraft,
  onDropped,
} from './drafts';
import { leaveTo } from './query-client';

afterEach(() => forgetDrafts());

const draft = (text: string, saved = '') => ({ text, saved, version: 1 });
/** Whether the browser would ask before it closes or reloads the page. */
const asks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
const [mine, other] = [draftPlace('jun', 'task-1'), draftPlace('jun', 'task-2')];

test('the browser asks only while something is not sent', () => {
  expect(asks()).toBe(false);
  keepDraft(mine, draft('The token is in the address'));
  expect(asks()).toBe(true);
  // Spaces, or the text as it was saved, are nothing to lose.
  keepDraft(mine, draft('  \n'));
  expect(asks()).toBe(false);
  keepDraft(mine, draft('Changed', 'Before'));
  expect(asks()).toBe(true);
  keepDraft(mine, draft('Before', 'Before'));
  expect([asks(), hasDrafts()]).toEqual([false, false]);
});

test('every person, organization, task and comment has a draft of its own', () => {
  keepDraft(mine, draft('one'));
  expect(draftAt(mine)?.text).toBe('one');
  for (const place of [
    draftPlace('mara', 'task-1'),
    draftPlace('jun', 'task-2'),
    draftPlace('jun', 'task-1', 'comment-1'),
  ])
    expect(draftAt(place)).toBeUndefined();
});

test('a sent one goes and the form hears it, but not what was typed after sending', () => {
  const told = vi.fn();
  const stop = onDropped(mine, told);
  keepDraft(mine, draft('First, and more'));
  dropDraft(mine, 'First');
  expect(draftAt(mine)?.text).toBe('First, and more');
  expect(told).not.toHaveBeenCalled();
  dropDraft(other);
  expect(told).not.toHaveBeenCalled();
  dropDraft(mine, 'First, and more');
  expect(draftAt(mine)).toBeUndefined();
  expect(told).toHaveBeenCalledOnce();
  stop();
});

test('nothing stays for the next person, and leaving is never held up by the question', () => {
  draftsBelongTo('user-jun');
  keepDraft(mine, draft('one'));
  draftsBelongTo('user-jun');
  expect(hasDrafts()).toBe(true);
  draftsBelongTo('user-mara');
  expect(hasDrafts()).toBe(false);

  keepDraft(mine, draft('one'));
  leaveTo('#signed-out');
  expect([hasDrafts(), asks()]).toEqual([false, false]);

  // Someone who leaves one organization keeps what they wrote in another one.
  keepDraft(mine, draft('one'));
  keepDraft(draftPlace('jun-elsewhere', 'task-9'), draft('two'));
  forgetDrafts('jun');
  expect(draftAt(mine)).toBeUndefined();
  expect(hasDrafts()).toBe(true);
});

test('drafts are never written to the storage of the browser', () => {
  keepDraft(mine, draft('The token is in the address'));
  expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
});
