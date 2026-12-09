import {
  computeHourometer,
  pickLatestReading,
  type DeliveryReading,
  type HourometerData,
} from "@/lib/deliveries/hourometer";

export { computeHourometer, pickLatestReading, type DeliveryReading, type HourometerData };

export function useBookingHourometer(deliveries: DeliveryReading[] | undefined): HourometerData {
  return computeHourometer(deliveries);
}
