// Compatibility spike only: a destination constraint, not authentication,
// redirect control, a production endpoint policy, or a LAN security boundary.
export function constrainSpikeEndpoint(pageOrigin, candidate) {
  const page = new URL(pageOrigin);
  const url = new URL(candidate.href);
  if (!['http:', 'https:'].includes(page.protocol) || page.username || page.password ||
      url.username || url.password || url.hash) throw new Error('Invalid spike endpoint');
  const http = url.protocol === page.protocol;
  const socket = url.protocol === (page.protocol === 'https:' ? 'wss:' : 'ws:');
  if ((!http && !socket) || url.host !== page.host ||
      !/^\/game(?:\/[A-Za-z0-9_-]+)*$/.test(url.pathname)) throw new Error('Invalid spike endpoint');
  return url.href;
}

// Reject fetch redirects in this spike; this does not control WebSocket redirects.
export function spikeFetch(input, options) {
  return fetch(input, {...options, redirect: 'error'});
}
