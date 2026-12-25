import { CirclePause } from 'lucide-react';
import { Flag } from './flag';

export const Suspended = () => <Flag Icon={CirclePause}>Suspended</Flag>;
/** For work of someone who was suspended or left. Which of the two is on the People page. */
export const NotActive = () => <Flag Icon={CirclePause}>No longer active</Flag>;
