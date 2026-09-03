// netlify/functions/records.js
// Cette fonction tourne côté serveur : le token n'est JAMAIS envoyé au navigateur.

exports.handler = async function (event) {
  const { AIRTABLE_TOKEN, BASE_ID, TABLE_NAME } = process.env;

  try {
    const records = [];
    let offset;

    do {
      const url = new URL(
        `https://api.airtable.com/v0/${BASE_ID}/${encodeURIComponent(TABLE_NAME)}`
      );
      if (offset) url.searchParams.set("offset", offset);

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${AIRTABLE_TOKEN}` },
      });

      if (!res.ok) {
        const body = await res.text();
        return {
          statusCode: res.status,
          body: JSON.stringify({ error: `Airtable a répondu ${res.status}`, detail: body }),
        };
      }

      const data = await res.json();
      records.push(...data.records);
      offset = data.offset;
    } while (offset);

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ records }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message }),
    };
  }
};
