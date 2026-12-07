import { LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";

const featureLoaders = {
  animation: () =>
    import("@/components/motion-features/animation").then(({ features }) => features),
  drag: () => import("@/components/motion-features/drag").then(({ features }) => features),
  layout: () => import("@/components/motion-features/layout").then(({ features }) => features),
  max: () => import("@/components/motion-features/max").then(({ features }) => features),
};

interface MotionProviderProps {
  features?: keyof typeof featureLoaders;
  children: ReactNode;
}

export function MotionProvider({ features = "animation", children }: MotionProviderProps) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={featureLoaders[features]} strict>
        {children}
      </LazyMotion>
    </MotionConfig>
  );
}
