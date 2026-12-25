type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const controls = 'input:not([type="search"]), textarea, select';

const valueOf = (control: Control) =>
  control instanceof HTMLInputElement && /^(checkbox|radio)$/.test(control.type)
    ? String(control.checked)
    : control.value;

/** What each field held when someone first reached it, which is always before they change it. */
const before = new WeakMap<Element, string>();
if (typeof document !== 'undefined')
  document.addEventListener('focusin', ({ target }) => {
    if (target instanceof Element && target.matches(controls) && !before.has(target))
      before.set(target, valueOf(target as Control));
  });

/** Whether someone changed a field in there and would lose that when it closes. */
export const hasUnsaved = (root: ParentNode, which = controls): boolean =>
  [...root.querySelectorAll<Control>(which)].some(
    (control) => before.has(control) && before.get(control) !== valueOf(control),
  );
