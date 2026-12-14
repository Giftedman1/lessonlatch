export function courseDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours
    ? hours +
        (hours === 1 ? " hour" : " hours") +
        (remainder ? " " + remainder + " min" : "")
    : minutes + " min";
}
