import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Table } from './Table';
import type { TableColumn } from './TableModels';

interface Fruit { id: string; name: string; }

const columns: TableColumn<Fruit>[] = [{ id: 'name', field: 'name', label: 'Name' }];

describe('Table grouping', () => {
  it('heads each record that has subItems and draws its subItems as rows', async () => {
    render(
      <Table<Fruit>
        columns={columns}
        onRequest={async ({ requestId }, respond) => respond({
          requestId,
          total: 2,
          records: [
            { id: 'g1', label: 'Citrus', subItems: [{ id: '1', name: 'Lemon' }, { id: '2', name: 'Lime' }] },
            { id: 'g2', label: 'Berries', subItems: [{ id: '3', name: 'Sloe' }] },
          ],
        })}
      />,
    );

    expect(await screen.findByText('Citrus')).toBeTruthy();
    expect(screen.getByText('Berries')).toBeTruthy();
    expect(screen.getByText('Lime')).toBeTruthy();
    expect(document.querySelectorAll('table-group table-row')).toHaveLength(3);
  });
});
