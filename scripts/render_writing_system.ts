import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  generateWritingSystem,
  specimenSvg,
  WRITING_MEDIA,
  WRITING_SYSTEM_TYPES,
} from '../src/lib/glyphs';

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: 'estuary' },
    type: { type: 'string', default: 'alphabet' },
    medium: { type: 'string', default: 'reed' },
    generations: { type: 'string', default: '0' },
    pictographs: { type: 'boolean', default: false },
    out: { type: 'string', default: 'writing-system.svg' },
  },
});
const type = WRITING_SYSTEM_TYPES.find((item) => item === values.type);
const medium = WRITING_MEDIA.find((item) => item === values.medium);
if (!type || !medium) throw new RangeError('Unknown writing system type or medium');
const system = generateWritingSystem(values.seed, {
  type,
  medium,
  generations: Number(values.generations),
  pictographs: values.pictographs,
});
writeFileSync(values.out, specimenSvg(system));
