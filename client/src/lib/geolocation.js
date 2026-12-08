/** Asks the browser for the user's position and rounds it to ~1 km (2 decimals). */
export function getApproximateLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Your browser does not support location access.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: Math.round(pos.coords.latitude * 100) / 100,
          longitude: Math.round(pos.coords.longitude * 100) / 100,
        }),
      (err) =>
        reject(
          new Error(
            err.code === 1
              ? 'Location permission was denied. You can still choose your city instead.'
              : 'Could not detect your location. Please choose your city instead.',
          ),
        ),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  });
}
