import type { ReactUIComponent } from '../Component';
import { createComponent } from '../Component';
import { Flex } from '../Flex';
import type { MatrixXYCategory } from './MatrixModels';
import type { MatrixXYCategoryRendererProps } from './DefaultMatrixXYCategoryRenderer';
import { createStyles } from '../../theme';

const useStyles = createStyles({
  matrixXYCategory: {
    position: 'relative',
  },
});

interface Props<T> {
  location: 'x' | 'y';
  renderer: ReactUIComponent<(props: MatrixXYCategoryRendererProps<T>) => JSX.Element>;
  value: MatrixXYCategory<T>;
  onChange(category: MatrixXYCategory<T>): void;
}

export const MatrixXYCategoryRenderer = createComponent('MatrixXYCategoryRenderer', function <T = unknown>({
  renderer: Renderer,
  location,
  ...props
}: Props<T>) {
  const { css } = useStyles();

  return (
    <Flex tagName="matrix-xy-category" className={css.matrixXYCategory}>
      <Renderer {...props} location={location} />
    </Flex>
  );
});
