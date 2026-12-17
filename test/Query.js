'use strict';

require('should');

const Query = require('../lib/Query');

describe("Query", () =>
{
  describe("fromObject", () =>
  {
    it("should return the specified object if it is an instance of Query", () =>
    {
      const query = new Query();

      Query.fromObject(query).should.be.equal(query);
    });

    it("should return an empty Query if no object is specified", () =>
    {
      Query.fromObject(null).should.be.eql(new Query());
    });

    it("should copy the specified properties", () =>
    {
      const queryObj = {
        selector: {name: 'and', args: [{name: 'eq', args: ['a', '1']}]},
        fields: {a: true},
        sort: {a: -1},
        skip: 10,
        limit: 10
      };

      const expected = new Query();
      expected.selector = queryObj.selector;
      expected.fields = queryObj.fields;
      expected.sort = queryObj.sort;
      expected.skip = queryObj.limit;
      expected.limit = queryObj.limit;

      Query.fromObject(queryObj).should.be.eql(expected);
    });
  });

  describe("toString", () =>
  {
    it("should return a string", () =>
    {
      new Query().toString().should.be.type('string');
    });

    it("should pass the specified options to the serializer", () =>
    {
      const queryObj = {
        selector: {
          name: 'and',
          args: [
            {name: 'eq', args: ['test', '(^.^)']}
          ]
        }
      };

      Query.fromObject(queryObj).toString({doubleEncode: true}).should.be.eql('test=%2528%255E.%255E%2529');
    });
  });

  describe("isEmpty", () =>
  {
    it("should return false if the skip property is not 0", () =>
    {
      Query.fromObject({skip: 10}).isEmpty().should.be.equal(false);
    });

    it("should return false if the limit property is not -1", () =>
    {
      Query.fromObject({limit: 10}).isEmpty().should.be.equal(false);
    });

    it("should return false if the fields object is not empty", () =>
    {
      Query.fromObject({fields: {a: true}}).isEmpty().should.be.equal(false);
    });

    it("should return false if the sort object is not empty", () =>
    {
      Query.fromObject({sort: {a: -1}}).isEmpty().should.be.equal(false);
    });

    it("should return false if the root selector Term has any args", () =>
    {
      Query.fromObject(
        {selector: {name: 'and', args: [{name: 'eq', args: ['a', 1]}]}}
      ).isEmpty().should.be.equal(false);
    });

    it("should return true if the Query is empty", () =>
    {
      new Query().isEmpty().should.be.equal(true);
    });
  });
});
