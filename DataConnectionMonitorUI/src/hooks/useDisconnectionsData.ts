import { useEffect, useState } from "react";

export const useDisconnectionsData = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [totalDisconnections, setTotalDisconnections] = useState(0);
  const [longestDisconnection, setLongestDisconnection] =
    useState<DisconnectionData>();
  const [disconnectionsByDate, setDisconnectionsByDate] = useState<{
    [date: string]: DisconnectionData[];
  }>({});
  const [groupedDisconnections, setGroupedDisconnections] = useState<
    GroupedDisconnection[]
  >([]);
  const [totalDowntime, setTotalDowntime] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);

    const fetchData = async () => {
      try {
        const response = await fetch("/api/disconnections", { signal: controller.signal });

        if (!response.ok) {
          throw new Error(`Disconnections request failed: ${response.status}`);
        }

        const contentType = response.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          throw new Error("Expected JSON response for disconnections");
        }

        const data = await response.json();
        if (controller.signal.aborted) return;
        const dataWithDates = data.map((item: any) => ({
          ...item,
          start: new Date(item.start),
        }));

        setTotalDisconnections(dataWithDates.length);

        setLongestDisconnection(
          [...dataWithDates].sort((a, b) => b.duration - a.duration)[0]
        );

        const disconnectionsByDate = dataWithDates.reduce(
          (acc: any, curr: any) => {
            const date = curr.start.toDateString();
            if (acc[date]) {
              acc[date].push(curr);
            } else {
              acc[date] = [curr];
            }
            return acc;
          },
          {}
        );

        setDisconnectionsByDate(disconnectionsByDate);

        const grouped: GroupedDisconnection[] = [];
        for (const date in disconnectionsByDate) {
          const disconnections = disconnectionsByDate[date];
          const totalDowntime = disconnections.reduce(
            (acc: number, curr: any) => acc + curr.duration,
            0
          );
          const averageDowntime = totalDowntime / disconnections.length;
          grouped.push({
            date: new Date(date),
            disconnections: disconnections.map((disconnection: any) => ({
              start: disconnection.start,
              downtime: disconnection.downtime,
            })),
            totalDowntime,
            averageDowntime,
          });
        }
        setGroupedDisconnections(grouped);

        setTotalDowntime(
          grouped.reduce((acc, curr) => acc + curr.totalDowntime, 0)
        );

      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Failed to fetch disconnections data", error);
          setError(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void fetchData();

    return () => controller.abort();
  }, [attempt]);

  return {
    loading,
    error,
    retry: () => setAttempt(previous => previous + 1),
    totalDisconnections,
    longestDisconnection,
    disconnectionsByDate,
    groupedDisconnections,
    totalDowntime,
  };
};
