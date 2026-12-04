import { createStyles } from '../../theme';
import { createComponent } from '../Component';
import { Flex } from '../Flex';
import { TableRow } from './TableRow';
import type { TableGroupRecord } from './TableModels';

const useStyles = createStyles(({ fields: { content: { normal } } }) => ({
  group: {
    width: '100%',
    minWidth: 'max-content',
    // The table drops the border of its last row; a group's last row keeps it, to part it from the next group.
    '&& table-row': {
      borderBottomWidth: 1,
    },
  },
  heading: {
    borderBottom: `1px solid ${normal.borderColor}`,
    backgroundColor: 'rgba(0 0 0 / 4%)',
    fontWeight: 600,
  },
  // Stays in view when the columns are scrolled sideways.
  headingText: {
    position: 'sticky',
    left: 0,
    padding: '6px 8px',
  },
}));

interface Props {
  group: TableGroupRecord;
}

/** One group of a table: its heading across the whole table, then a row for each of its `subItems`. */
export const TableGroup = createComponent('TableGroup', ({ group }: Props) => {
  const { css } = useStyles();

  return (
    <Flex tagName="table-group" isVertical disableGrow className={css.group}>
      <Flex tagName="table-group-heading" disableGrow className={css.heading}>
        <Flex tagName="table-group-heading-text" disableGrow className={css.headingText}>{group.label}</Flex>
      </Flex>
      {group.subItems.map((record, index) => <TableRow key={record.id} record={record} index={index} />)}
    </Flex>
  );
});
