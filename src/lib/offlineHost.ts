export function isPreviewHost(host: string) {
  const label = host.split('.')[0];
  return ((host.endsWith('.lovable.app') || host.endsWith('.gpt-eng.com') || host.endsWith('.gptengineer.run')) &&
    (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label) || /^project--.+-dev$/.test(label))) ||
    ['lovableproject.com', 'lovableproject-dev.com', 'beta.lovable.dev'].some(domain => host === domain || host.endsWith(`.${domain}`));
}