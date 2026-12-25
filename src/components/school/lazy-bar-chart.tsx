import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Recharts lives in this chunk only, loaded lazily so the portal/dashboard
 *  first paint never waits for the chart library. */
export function LazyBarChart({ data, color = "#1d4e89" }: { data: Array<{ name: string; mean: number }>; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid stroke="#e3dac8" vertical={false} />
        <XAxis dataKey="name" tick={{ fill: "#6b6258", fontSize: 12 }} />
        <YAxis domain={[0, 100]} tick={{ fill: "#6b6258", fontSize: 12 }} />
        <Tooltip />
        <Bar dataKey="mean" fill={color} radius={3} />
      </BarChart>
    </ResponsiveContainer>
  );
}
