import 'framer-motion';

declare module 'framer-motion' {
  interface Transition {
    ease?: string | number[] | ((t: number) => number);
  }
}