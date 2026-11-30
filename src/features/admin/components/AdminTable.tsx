import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { Button } from '@/components/ui';

export function AdminTable<T>({ rows, columns, caption }: { rows: T[]; columns: ColumnDef<T>[]; caption: string }) {
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() });
  return <div className="admin-table-scroll"><table className="admin-table">
    <caption className="sr-only">{caption}</caption>
    <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header => <th key={header.id} scope="col">
      {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
    </th>)}</tr>)}</thead>
    <tbody>{table.getRowModel().rows.map(row => <tr key={row.id}>{row.getVisibleCells().map(cell => <td key={cell.id}>
      {flexRender(cell.column.columnDef.cell, cell.getContext())}
    </td>)}</tr>)}</tbody>
  </table></div>;
}

export function AdminPagination({ offset, total, onChange }: { offset: number; total: number; onChange: (offset: number) => void }) {
  return <div className="admin-pagination">
    <p>{total ? `${offset + 1}–${Math.min(offset + 25, total)} من ${total}` : '0 نتيجة'}</p>
    <div className="flex gap-2">
      <Button theme="staff" variant="outline" disabled={!offset} onClick={() => onChange(Math.max(0, offset - 25))}>السابق</Button>
      <Button theme="staff" variant="outline" disabled={offset + 25 >= total} onClick={() => onChange(offset + 25)}>التالي</Button>
    </div>
  </div>;
}
