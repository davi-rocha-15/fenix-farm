import Link from "next/link";
import { cn } from "@/lib/utils";

export type Column<T> = {
  header: string;
  cell: (row: T) => React.ReactNode;
  align?: "right";
  /** Shown as the card title on phones. */
  primary?: boolean;
  /** Hidden in the phone card. */
  wideOnly?: boolean;
};

/**
 * A table from 640px up, a list of cards below (tablet on the bench, iPhone in the hand).
 * With rowHref, each row/card is a link.
 */
export function DataList<T>({
  rows,
  columns,
  rowKey,
  rowHref,
  rowClassName,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  rowHref?: (row: T) => string;
  rowClassName?: (row: T) => string | undefined;
}) {
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const rest = columns.filter((c) => c !== primary && !c.wideOnly);
  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border sm:block">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              {columns.map((c) => (
                <th key={c.header} scope="col" className={cn("px-3 py-2.5 font-medium", c.align === "right" && "text-right")}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className={cn("border-t", rowHref && "hover:bg-muted/40", rowClassName?.(row))}>
                {columns.map((c, i) => (
                  <td key={c.header} className={cn("px-3 py-2.5 align-middle", c.align === "right" && "text-right tabular-nums")}>
                    {rowHref && i === 0 ? (
                      <Link href={rowHref(row)} className="font-medium underline-offset-4 hover:underline">
                        {c.cell(row)}
                      </Link>
                    ) : (
                      c.cell(row)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-2 sm:hidden">
        {rows.map((row) => {
          const body = (
            <>
              <div className="font-medium">{primary.cell(row)}</div>
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                {rest.map((c) => (
                  <div key={c.header} className="contents">
                    <dt className="text-muted-foreground">{c.header}</dt>
                    <dd className="min-w-0 text-right break-words tabular-nums">{c.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            </>
          );
          return (
            <li key={rowKey(row)} className={cn("rounded-lg border", rowClassName?.(row))}>
              {rowHref ? (
                <Link href={rowHref(row)} className="block p-3 active:bg-muted/50">
                  {body}
                </Link>
              ) : (
                <div className="p-3">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
