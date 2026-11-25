/** The Rail Routes network: cities of India (longitude, latitude) and the routes between them.
 *  Route colours: 0 pink, 1 white, 2 blue, 3 yellow, 4 orange, 5 black, 6 red, 7 green, 8 grey (any colour). */
export const CITIES: [string, number, number][] = [
  ['Srinagar', 74.8, 34.1], ['Amritsar', 74.9, 31.6], ['Chandigarh', 76.8, 30.7], ['Dehradun', 78.0, 30.3], ['Delhi', 77.2, 28.6],
  ['Jaipur', 75.8, 26.9], ['Agra', 78.0, 27.2], ['Lucknow', 80.9, 26.8], ['Varanasi', 83.0, 25.3], ['Patna', 85.1, 25.6],
  ['Darjeeling', 88.3, 27.0], ['Guwahati', 91.7, 26.1], ['Imphal', 93.9, 24.8], ['Kolkata', 88.4, 22.6], ['Ranchi', 85.3, 23.3],
  ['Bhubaneswar', 85.8, 20.3], ['Raipur', 81.6, 21.3], ['Nagpur', 79.1, 21.1], ['Bhopal', 77.4, 23.3], ['Indore', 75.9, 22.7],
  ['Jaisalmer', 70.9, 26.9], ['Jodhpur', 73.0, 26.3], ['Udaipur', 73.7, 24.6], ['Ahmedabad', 72.6, 23.0], ['Surat', 72.8, 21.2],
  ['Mumbai', 72.9, 19.1], ['Pune', 73.9, 18.5], ['Goa', 73.8, 15.5], ['Hyderabad', 78.5, 17.4], ['Visakhapatnam', 83.2, 17.7],
  ['Mangaluru', 74.9, 12.9], ['Bengaluru', 77.6, 13.0], ['Chennai', 80.3, 13.1], ['Puducherry', 79.8, 11.9], ['Kochi', 76.3, 10.0],
  ['Madurai', 78.1, 9.9], ['Thiruvananthapuram', 76.9, 8.5],
];
const id = (n: string) => CITIES.findIndex((c) => c[0] === n);
/** [cityA, cityB, length, colours] — two colours make a double route */
const RAW: [string, string, number, number[]][] = [
  ['Srinagar', 'Amritsar', 3, [6]], ['Srinagar', 'Chandigarh', 4, [8]], ['Amritsar', 'Chandigarh', 2, [2]], ['Amritsar', 'Delhi', 4, [3]],
  ['Chandigarh', 'Delhi', 2, [0, 5]], ['Chandigarh', 'Dehradun', 2, [8]], ['Dehradun', 'Delhi', 2, [7]], ['Dehradun', 'Lucknow', 4, [1]],
  ['Delhi', 'Jaipur', 2, [4, 1]], ['Delhi', 'Agra', 2, [6, 2]], ['Delhi', 'Lucknow', 4, [0]], ['Agra', 'Jaipur', 2, [8]], ['Agra', 'Lucknow', 3, [5]],
  ['Agra', 'Bhopal', 4, [7]], ['Jaipur', 'Jodhpur', 2, [3]], ['Jaipur', 'Udaipur', 3, [0]], ['Jaipur', 'Indore', 4, [6]], ['Jodhpur', 'Jaisalmer', 2, [8]],
  ['Jodhpur', 'Udaipur', 2, [2]], ['Jodhpur', 'Ahmedabad', 3, [4]], ['Jaisalmer', 'Ahmedabad', 4, [5]], ['Udaipur', 'Ahmedabad', 2, [7]],
  ['Udaipur', 'Indore', 3, [1]], ['Ahmedabad', 'Surat', 2, [6, 3]], ['Ahmedabad', 'Indore', 3, [8]], ['Surat', 'Mumbai', 2, [7, 5]], ['Surat', 'Indore', 3, [0]],
  ['Mumbai', 'Pune', 1, [8, 8]], ['Mumbai', 'Goa', 4, [2]], ['Pune', 'Goa', 3, [6]], ['Pune', 'Hyderabad', 4, [3]], ['Pune', 'Nagpur', 5, [4]],
  ['Goa', 'Mangaluru', 3, [1]], ['Goa', 'Bengaluru', 4, [5]], ['Mangaluru', 'Bengaluru', 3, [7]], ['Mangaluru', 'Kochi', 4, [0]],
  ['Bengaluru', 'Chennai', 3, [4, 2]], ['Bengaluru', 'Hyderabad', 4, [6]], ['Bengaluru', 'Kochi', 4, [3]], ['Bengaluru', 'Madurai', 4, [8]],
  ['Kochi', 'Thiruvananthapuram', 2, [5]], ['Kochi', 'Madurai', 2, [1]], ['Madurai', 'Thiruvananthapuram', 2, [8]], ['Madurai', 'Puducherry', 3, [7]],
  ['Puducherry', 'Chennai', 1, [6]], ['Chennai', 'Hyderabad', 4, [0, 5]], ['Chennai', 'Visakhapatnam', 5, [3]], ['Hyderabad', 'Nagpur', 4, [2]],
  ['Hyderabad', 'Visakhapatnam', 4, [4]], ['Visakhapatnam', 'Bhubaneswar', 3, [7]], ['Visakhapatnam', 'Raipur', 4, [1]], ['Nagpur', 'Bhopal', 3, [0]],
  ['Nagpur', 'Raipur', 2, [8]], ['Nagpur', 'Indore', 4, [5]], ['Bhopal', 'Indore', 1, [3]], ['Raipur', 'Ranchi', 4, [6]], ['Raipur', 'Bhubaneswar', 4, [2]],
  ['Bhubaneswar', 'Kolkata', 3, [1, 4]], ['Bhubaneswar', 'Ranchi', 3, [8]], ['Ranchi', 'Kolkata', 3, [0]], ['Ranchi', 'Patna', 2, [7]], ['Ranchi', 'Varanasi', 3, [3]],
  ['Patna', 'Varanasi', 2, [8]], ['Patna', 'Kolkata', 4, [5]], ['Patna', 'Darjeeling', 3, [6]], ['Varanasi', 'Lucknow', 2, [2, 4]], ['Kolkata', 'Darjeeling', 4, [7]],
  ['Kolkata', 'Guwahati', 6, [8]], ['Darjeeling', 'Guwahati', 3, [1]], ['Guwahati', 'Imphal', 3, [0]], ['Lucknow', 'Patna', 4, [8]], ['Bhopal', 'Lucknow', 5, [1]],
];
export interface Route { a: number; b: number; len: number; color: number; twin: number }
export const ROUTES: Route[] = [];
for (const [a, b, len, cols] of RAW) {
  const first = ROUTES.length;
  cols.forEach((c, k) => ROUTES.push({ a: id(a), b: id(b), len, color: c, twin: cols.length > 1 ? first + (1 - k) : -1 }));
}
export const TICKET_PAIRS: [string, string][] = [
  ['Delhi', 'Chennai'], ['Mumbai', 'Kolkata'], ['Srinagar', 'Thiruvananthapuram'], ['Jaipur', 'Hyderabad'], ['Amritsar', 'Kolkata'],
  ['Ahmedabad', 'Bengaluru'], ['Lucknow', 'Mumbai'], ['Guwahati', 'Delhi'], ['Goa', 'Kolkata'], ['Jaisalmer', 'Patna'],
  ['Imphal', 'Chennai'], ['Pune', 'Varanasi'], ['Udaipur', 'Madurai'], ['Chandigarh', 'Bhubaneswar'], ['Kochi', 'Nagpur'],
  ['Surat', 'Visakhapatnam'], ['Dehradun', 'Goa'], ['Bhopal', 'Puducherry'], ['Agra', 'Mangaluru'], ['Darjeeling', 'Hyderabad'],
  ['Indore', 'Ranchi'], ['Raipur', 'Bengaluru'], ['Jodhpur', 'Lucknow'], ['Delhi', 'Mumbai'], ['Kolkata', 'Chennai'],
  ['Srinagar', 'Jaipur'], ['Ahmedabad', 'Nagpur'], ['Madurai', 'Hyderabad'], ['Patna', 'Bhopal'], ['Guwahati', 'Bhubaneswar'],
  ['Mumbai', 'Bengaluru'], ['Amritsar', 'Jaisalmer'], ['Agra', 'Varanasi'], ['Pune', 'Chennai'], ['Thiruvananthapuram', 'Bengaluru'],
].map(([a, b]) => [a, b]);
export const cityId = id;
