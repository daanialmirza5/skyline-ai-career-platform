// In-process domain events (evidence changed, drive created, …). Graph sync and n8n hooks subscribe here.
import { EventEmitter } from 'node:events';
export const bus = new EventEmitter();
bus.setMaxListeners(50);
