import {
  Activity,
  Droplets,
  PersonStanding,
  Sun,
  Thermometer,
  Users,
  Volume2,
  Wind,
  type LucideIcon,
} from "lucide-react";
import type { MetricKey } from "@/lib/metrics";

export const METRIC_ICONS: Record<MetricKey, LucideIcon> = {
  temperature: Thermometer,
  humidity: Droplets,
  co2: Wind,
  noise_db: Volume2,
  lux: Sun,
  motion_level: Activity,
  distance_cm: PersonStanding,
  occupancy: Users,
};
