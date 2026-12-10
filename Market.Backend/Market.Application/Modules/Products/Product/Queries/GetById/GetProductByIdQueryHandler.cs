namespace Market.Application.Modules.Products.Product.Queries.GetById
{
    public sealed class GetProductByIdQueryHandler(IAppDbContext ctx, IAppCurrentUser currentUser) : IRequestHandler<GetProductByIdQuery, GetProductByIdQueryDto>
    {
        public async Task<GetProductByIdQueryDto> Handle(GetProductByIdQuery request, CancellationToken ct)
        {
            var showPrices = currentUser.IsAuthenticated;
            var product = await ctx.Products
                .Where(x => x.Id == request.Id)
                .Select(x => new GetProductByIdQueryDto
                {
                    Id = x.Id,
                    StoreEntityId = x.StoreEntityId,
                    BranchEntityId = x.BranchEntityId,
                    CategoryEntityId = x.CategoryEntityId,
                    BrandEntityId = x.BrandEntityId,
                    Name = x.Name,
                    Description = x.Description,
                    ImageURL = x.ImageURL,
                    CategoryName = x.CategoryEntity != null ? x.CategoryEntity.Name : null,
                    BrandName = x.BrandEntity != null ? x.BrandEntity.Name : null,
                    StoreLabel = x.StoreEntity != null ? x.StoreEntity.Name : null,
                    LowestPrice = showPrices ? x.Prices.Select(p => (decimal?)p.Amount).Min() : null,
                    DateAdded = x.DateAdded
                })
                .FirstOrDefaultAsync(ct);

            if (product is null)
                throw new MarketNotFoundException($"Product (ID={request.Id}) nije pronađen.");

            return product;
        }
    }
}
