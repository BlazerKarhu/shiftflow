export function createClock(timeZone: string) {
  const clock = new Intl.DateTimeFormat('fi-FI', {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  return (timestamp: number) => clock.format(timestamp)
}
