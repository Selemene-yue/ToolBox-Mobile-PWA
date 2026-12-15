import t2s    from './tools/t2s/index.js';
import reflow from './tools/reflow/index.js';

export const TOOLS = [
  t2s,
  reflow,
];

export function getTool(id){
  return TOOLS.find(t => t.id === id);
}