// Import this first in every script that runs someone's code in a frame.

/** Connections between browsers (WebRTC) don't follow a page's security policy, so the only way to close them is to take them away. Workers never have them. */
for (const name of Object.getOwnPropertyNames(window)) if (/RTC/.test(name)) delete (window as unknown as Record<string, unknown>)[name];
export {};
