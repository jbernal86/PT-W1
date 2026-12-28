// Which demos have fitted key poses. Written by the same script as the files beside it.
import { RNC_FIT } from './rnc';
import { SCISSOR_SWEEP_FIT } from './scissor-sweep';
import { SIDE_TO_MOUNT_FIT } from './side-to-mount';
import type { PairPose } from '../../engine/pose';

export const FITTED: Record<string, Record<string, PairPose>> = {
  'tech-rnc': RNC_FIT,
  'tech-scissor-sweep': SCISSOR_SWEEP_FIT,
  'tech-side-to-mount': SIDE_TO_MOUNT_FIT,
};
