import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
export default function DistanceChart({
  distance,
  uk,
  intraEU,
}: {
  distance: number;
  uk: boolean;
  intraEU: boolean | null | undefined;
}) {
  const band =
    distance <= 1500
      ? 0
      : distance <= 3500
        ? 1
        : uk
          ? 2
          : intraEU == null
            ? -1
            : intraEU
              ? 1
              : 2;
  const data = [
    { name: "Up to 1,500 km", amount: uk ? 220 : 250 },
    { name: "Middle band", amount: uk ? 350 : 400 },
    { name: "Long haul", amount: uk ? 520 : 600 },
  ];
  return (
    <div
      aria-label="Base compensation by distance band"
      style={{ height: 175 }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <XAxis dataKey="name" stroke="#a5b4ca" fontSize={11} />
          <YAxis stroke="#a5b4ca" fontSize={11} />
          <Tooltip />
          <Bar dataKey="amount" name={uk ? "GBP" : "EUR"}>
            <Cell fill={band === 0 ? "#468aff" : "#405571"} />
            <Cell fill={band === 1 ? "#468aff" : "#405571"} />
            <Cell fill={band === 2 ? "#468aff" : "#405571"} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
