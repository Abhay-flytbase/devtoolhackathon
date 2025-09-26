import { Actor, ActorState } from '@liquidmetal-ai/raindrop-framework';
import { Env } from './raindrop.gen.js';

export class InventoryReservations extends Actor<Env> {
  constructor(state: ActorState, env: Env) {
    super(state, env);
  }
}
