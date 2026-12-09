// No Node imports: the sandbox UI uses this in the browser.

/**
 * An app's short name: the last segment of its id, without the first matching prefix.
 * `com.example.widgets-clocks` with prefix `widgets-` is `clocks`.
 * @param {string} id
 * @param {string[]} [stripPrefixes]
 */
export const shortName = (id, stripPrefixes = []) => {
  const last = id.slice(id.lastIndexOf(".") + 1);
  const prefix = stripPrefixes.find((candidate) => last.startsWith(candidate));
  return prefix ? last.slice(prefix.length) : last;
};
