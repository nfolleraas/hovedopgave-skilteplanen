import type { Page } from '@playwright/test';

export const municipality = {
  id: 7,
  name: 'Testkommune',
  region: 'Region Syddanmark',
  email: 'kontakt@example.test',
  phoneNumber: '12345678',
  addressId: 'test-address',
  address: {
    uuid: 'test-address',
    street: 'Vestergade',
    houseNumber: '2',
    postalCode: '5000',
    city: 'Odense C',
  },
};

/**
 * Supplies address suggestions and details from the given fixture.
 * @param page - The page whose address requests are intercepted
 * @param address - The address returned by the mock service
 * @returns Nothing
 */
export async function mockAddressSearch(
  page: Page,
  address = municipality.address,
): Promise<void> {
  await page.route(
    'https://adressevaelger.dk/husnumre/soeg?*',
    /**
     * Returns the address fixture as a search suggestion.
     * @param route - The intercepted address search request
     * @returns A promise that resolves after sending the response
     */
    (route) =>
      route.fulfill({
        json: {
          status: 'ok',
          fund: [
            {
              id: address.uuid,
              titel: `${address.street} ${address.houseNumber}, ${address.postalCode} ${address.city}`,
              type: 'husnummer',
            },
          ],
        },
      }),
  );
  await page.route(
    `https://adressevaelger.dk/husnumre/${address.uuid}?*`,
    /**
     * Returns the full address fixture for the selected suggestion.
     * @param route - The intercepted address details request
     * @returns A promise that resolves after sending the response
     */
    (route) =>
      route.fulfill({
        json: {
          status: 'ok',
          husnummer: {
            status: '3',
            vejnavn: address.street,
            husnummertekst: address.houseNumber,
            postnummer: { postnr: address.postalCode, navn: address.city },
          },
        },
      }),
  );
}
