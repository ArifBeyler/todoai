import { Easing, FadeInDown, FadeOutDown, Keyframe, ReduceMotion } from 'react-native-reanimated';

const easing = Easing.bezier(.22, 1, .36, 1);
export const conversationEnter = FadeInDown.duration(300)
  .withInitialValues({ transform: [{ translateY: 16 }] }).easing(easing).reduceMotion(ReduceMotion.System);

export const messageEnter = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 9 }, { scale: .95 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing },
}).duration(200).reduceMotion(ReduceMotion.System);

export const sheetEnter = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 48 }] },
  86: { opacity: 1, transform: [{ translateY: -1 }], easing },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing },
}).duration(370).reduceMotion(ReduceMotion.System);
export const sheetExit = FadeOutDown.duration(240).easing(easing).reduceMotion(ReduceMotion.System);
