/**
 * Determines if the given string is parsable as JSON.
 * @param {*} string the string which is being checked.
 * @return {boolean} A boolean of if the given string is parsable as JSON or not.
 */
export function isJson(string) {
  try {
    JSON.parse(string);
  } catch (error) {
    return false;
  }
  return true;
}
