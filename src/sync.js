export const MAX_POSITION = 43200;
export function targetPosition(state, now = Date.now()) {
  return Math.min(MAX_POSITION, Math.max(0, state.position + (state.status === 'playing' ? Math.max(0, now - state.updatedAt) / 1000 : 0)));
}
export function initialPlayback(now = Date.now(), previous = { revision: 0, epoch: 0 }) {
  return { status: 'paused', position: 0, updatedAt: now, revision: previous.revision + 1, epoch: previous.epoch + 1 };
}
export function transition(state, action, now = Date.now()) {
  let position = targetPosition(state, now);
  let status = state.status;
  switch (action.type) {
    case 'play': status = 'playing'; break;
    case 'pause': status = 'paused'; break;
    case 'seek':
      if (!Number.isFinite(action.position) || action.position < 0 || action.position > MAX_POSITION) throw new Error('Geçersiz video zamanı.');
      position = action.position; break;
    case 'replay': position = 0; status = 'playing'; break;
    case 'ended': status = 'ended'; break;
    default: throw new Error('Geçersiz oynatma işlemi.');
  }
  if (action.type === 'play' && state.status === 'ended') position = 0;
  return { ...state, status, position, updatedAt: now, revision: state.revision + 1 };
}
export function clockSample(sentAt, receivedAt, serverAt) {
  const rtt = receivedAt - sentAt;
  return { rtt, offset: serverAt - (sentAt + receivedAt) / 2 };
}
export function shouldCorrect(actual, target, lastCorrection, now) {
  return Number.isFinite(actual) && Number.isFinite(target) && Math.abs(actual - target) >= 0.75 && now - lastCorrection >= 5000;
}
