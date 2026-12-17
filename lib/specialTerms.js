'use strict';

module.exports = {
  select: selectTermHandler,
  exclude: selectTermHandler,
  sort: sortTermHandler,
  limit: limitTermHandler
};

/**
 * @param {Query} query
 * @param {string} name
 * @param {Array} args
 */
function selectTermHandler(query, name, args)
{
  const value = name === 'select';

  if (!query.fields || value || args.length !== 1 || args[0] !== '_id')
  {
    query.fields = {};
  }

  for (let i = 0, l = args.length; i < l; ++i)
  {
    let field = args[i];

    if (Array.isArray(field))
    {
      field = field.join('.');
    }

    query.fields[field] = value;
  }
}

/**
 * @param {Query} query
 * @param {string} name
 * @param {Array} args
 */
function sortTermHandler(query, name, args)
{
  query.sort = {};

  for (let i = 0, l = args.length; i < l; ++i)
  {
    let field = args[i];

    if (Array.isArray(field))
    {
      field = field.join('.');
    }

    if (field[0] === '-')
    {
      query.sort[field.slice(1)] = -1;
    }
    else if (field[0] === '+')
    {
      query.sort[field.slice(1)] = 1;
    }
    else
    {
      query.sort[field] = 1;
    }
  }
}

/**
 * @param {Query} query
 * @param {string} name
 * @param {Array} args
 */
function limitTermHandler(query, name, args)
{
  const limit = parseInt(args[0], 10);
  let skip = 0;

  if (args.length > 1)
  {
    skip = parseInt(args[1], 10);
  }

  query.limit = isNaN(limit) ? -1 : limit;
  query.skip = isNaN(skip) || skip < 0 ? 0 : skip;
}
